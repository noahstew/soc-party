"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { HomeHelp } from "./home-help";
import { RoomEntry } from "./room-entry";
import { siteName } from "@/lib/site";
import { useToast } from "@/lib/use-toast";
import { LobbyView } from "./lobby-view";
import { Button } from "@/components/ui/button";
import { AudioController } from "@/components/audio-controller";
import { sonkAudio } from "@/games/sonk-audio";
import {
  isGameState,
  isLobby,
  type ClientMessage,
  type GameState,
  type Lobby,
  type Session,
} from "@/lib/protocol";
import { SonkGame } from "@/games/sonk-game";
import { sonkTitle } from "@/games/sonk-title";
import { useDocumentTitle } from "@/lib/use-document-title";
import { classifyStatus, nextRetryDelay } from "./reconnect";
import { RoomRecovery, type Recovery } from "./room-recovery";

const storageKey = "sonk-party.guest";
const nameStorageKey = "sonk-party.name";
type Credential = { code: string; token: string };
// "reconnecting" retries on its own; "disconnected" waits for the player.
type Connection = "connecting" | "connected" | "reconnecting" | "disconnected";

function remember(credential: Credential | null) {
  try {
    if (credential)
      sessionStorage.setItem(storageKey, JSON.stringify(credential));
    else sessionStorage.removeItem(storageKey);
  } catch {
    // Play remains available when browser storage is disabled.
  }
}

/** The server limits requests per network. It says when to try again. */
class TooManyRequestsError extends Error {
  readonly retryAfterMs: number | null;
  constructor(reason: string, retryAfter: string | null) {
    const seconds = Number(retryAfter);
    const valid = Number.isInteger(seconds) && seconds > 0;
    const wait = valid
      ? `in ${seconds} ${seconds === 1 ? "second" : "seconds"}`
      : "in a minute";
    super(`${reason} Try again ${wait}.`);
    this.retryAfterMs = valid ? seconds * 1000 : null;
  }
}

/** The server, or a proxy in front of it, answered with an error status. */
class ResponseError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function intent(
  apiURL: string,
  path: string,
  body: object,
): Promise<Session> {
  const response = await fetch(`${apiURL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 429) {
    // A hosting proxy can also send this status, with a body that is not JSON.
    const body: unknown = await response.json().catch(() => null);
    const openRooms =
      typeof body === "object" &&
      body !== null &&
      "error" in body &&
      body.error === "too many rooms are open on your network";
    throw new TooManyRequestsError(
      openRooms
        ? "Too many rooms are open on your network."
        : "Too many attempts from your network.",
      response.headers.get("Retry-After"),
    );
  }
  // A proxy can answer with a page that is not JSON, such as a 503 while the host wakes.
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      typeof data === "object" &&
      data !== null &&
      "error" in data &&
      typeof data.error === "string"
        ? data.error
        : "Unable to join. Please try again.";
    throw new ResponseError(message, response.status);
  }
  if (
    typeof data !== "object" ||
    data === null ||
    !("token" in data) ||
    typeof data.token !== "string" ||
    !/^[a-f0-9]{64}$/.test(data.token) ||
    !("lobby" in data) ||
    !isLobby(data.lobby)
  ) {
    throw new Error("The server returned an invalid room. Please try again.");
  }
  return { token: data.token, lobby: data.lobby };
}

export function RoomLobby({ apiURL }: { apiURL: string }) {
  // Follows replaceState too, so it stays right after joining or leaving a room.
  const onHome = usePathname() === "/";
  const [name, setName] = useState("");
  const [sharedCode, setSharedCode] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [credential, setCredential] = useState<Credential | null>(null);
  const [lobby, setLobby] = useState<Lobby | null>(null);
  const [game, setGame] = useState<GameState | null>(null);
  const [busy, setBusy] = useState(false);
  const { notify, dismiss } = useToast();
  const [connection, setConnection] = useState<Connection>("connecting");
  const [retry, setRetry] = useState(0);
  const [shareURL, setShareURL] = useState("");
  const socket = useRef<WebSocket | null>(null);
  const restored = useRef(false);
  const previousPlayers = useRef(new Set<string>());
  const [recovery, setRecovery] = useState<Recovery | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const gameTitle =
    lobby?.games.find((choice) => choice.id === lobby.gameId)?.title ?? "Game";
  useDocumentTitle(
    !lobby
      ? null
      : game
        ? sonkTitle(game)
        : `${gameTitle} lobby (${lobby.players.length}/${lobby.maxPlayers}) · ${siteName}`,
  );

  function accept(session: Session) {
    const next = { code: session.lobby.code, token: session.token };
    remember(next);
    const playerName = session.lobby.players.find(
      (player) => player.id === session.lobby.youId,
    )?.name;
    if (playerName) {
      setName(playerName);
      try {
        localStorage.setItem(nameStorageKey, playerName);
      } catch {
        // Shared links still work with an explicit name when storage is disabled.
      }
    }
    window.history.replaceState(null, "", `/lobby?room=${next.code}`);
    previousPlayers.current = new Set(
      session.lobby.players.map((player) => player.id),
    );
    setLobby(session.lobby);
    setCredential(next);
    setConnection("connecting");
  }

  /**
   * Restores a saved seat after a reload. Only an answer that the room or seat is gone
   * clears it; while the server cannot answer, this keeps the seat and tries again.
   */
  async function recoverSession(saved: Credential, cancelled: () => boolean) {
    setRecovery({ code: saved.code, state: "reconnecting" });
    const started = Date.now();
    for (let attempt = 1; ; attempt += 1) {
      try {
        const session = await intent(
          apiURL,
          `/api/rooms/${saved.code}/reconnect`,
          { token: saved.token },
        );
        // Persist a rotated token even if the component unmounted while HTTP completed.
        remember({ code: session.lobby.code, token: session.token });
        if (cancelled()) return;
        setRecovery(null);
        accept(session);
        return;
      } catch (err) {
        const limited = err instanceof TooManyRequestsError;
        const failure = limited
          ? "transient"
          : classifyStatus(err instanceof ResponseError ? err.status : null);
        if (failure === "gone") remember(null);
        if (cancelled()) return;
        if (failure === "gone") {
          setRecovery(null);
          setSharedCode(null);
          notify(
            "Your previous room has expired. Create or join a room below.",
            "error",
          );
          return;
        }
        const delay =
          failure === "transient"
            ? nextRetryDelay(
                attempt,
                Date.now() - started,
                limited ? (err.retryAfterMs ?? 0) : 0,
              )
            : null;
        if (delay === null) {
          setRecovery({ code: saved.code, state: "failed" });
          notify(
            "Unable to reach your room. Try again, or return home.",
            "error",
          );
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, delay));
        if (cancelled()) return;
      }
    }
  }

  useEffect(() => {
    let cancelled = false;
    // A deferred read avoids using browser globals during server rendering.
    void Promise.resolve().then(async () => {
      if (cancelled) return;
      if (restored.current) return;
      restored.current = true;
      const urlCode = new URL(window.location.href).searchParams.get("room");
      const targetCode =
        urlCode && /^[A-Z2-9]{6}$/i.test(urlCode)
          ? urlCode.toUpperCase()
          : null;
      if (targetCode) {
        setCode(targetCode);
        setSharedCode(targetCode);
        window.history.replaceState(null, "", `/lobby?room=${targetCode}`);
      } else if (urlCode) {
        notify("Enter the six-character room code.", "error");
      }
      let saved: unknown = null;
      let savedName = "";
      try {
        savedName = localStorage.getItem(nameStorageKey)?.trim() ?? "";
      } catch {
        // Names can be entered manually when storage is disabled.
      }
      if (!savedName || Array.from(savedName).length > 12) savedName = "";
      if (savedName) setName((current) => current || savedName);
      try {
        saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
      } catch {
        // A corrupt or unavailable session must not block shared links.
      }
      const credential =
        typeof saved === "object" &&
        saved !== null &&
        "code" in saved &&
        typeof saved.code === "string" &&
        /^[A-Z2-9]{6}$/.test(saved.code) &&
        "token" in saved &&
        typeof saved.token === "string"
          ? { code: saved.code, token: saved.token }
          : null;
      const recover =
        credential && (!targetCode || targetCode === credential.code);
      if (recover) {
        await recoverSession(credential, () => cancelled);
        return;
      }
      if (!(targetCode && savedName)) return;
      setBusy(true);
      try {
        const session = await intent(apiURL, `/api/rooms/${targetCode}/join`, {
          name: savedName,
        });
        remember({ code: session.lobby.code, token: session.token });
        if (!cancelled) {
          accept(session);
          notify("Room joined!", "info");
        }
      } catch (err) {
        if (!cancelled) {
          setSharedCode(null);
          notify(
            err instanceof Error
              ? err.message
              : "Unable to reach the server. Try again.",
            "error",
          );
        }
      } finally {
        if (!cancelled) setBusy(false);
      }
    });
    return () => {
      cancelled = true;
    };
    // Runs once per mount (guarded by `restored`); recoverSession reads only apiURL,
    // notify and state setters, so a newer copy would behave the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiURL, notify]);

  useEffect(() => {
    if (!credential) return;
    let stopped = false;
    let retries = 0;
    let lostAt: number | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let heartbeat: ReturnType<typeof setInterval> | undefined;
    let current: WebSocket | null = null;
    const connect = () => {
      if (stopped) return;
      const url = new URL(`/api/rooms/${credential.code}/ws`, apiURL);
      url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(url);
      current = ws;
      socket.current = ws;
      ws.onopen = () => {
        if (stopped) {
          ws.close();
          return;
        }
        ws.send(
          JSON.stringify({
            type: "session_auth",
            payload: { token: credential.token },
          } satisfies ClientMessage),
        );
        heartbeat = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN)
            ws.send(
              JSON.stringify({
                type: "ping",
                payload: {},
              } satisfies ClientMessage),
            );
        }, 20000);
      };
      ws.onmessage = (event: MessageEvent<string>) => {
        if (stopped) return;
        try {
          const message: unknown = JSON.parse(event.data);
          if (
            typeof message !== "object" ||
            message === null ||
            !("type" in message) ||
            !("payload" in message)
          )
            throw new Error("invalid message");
          if (message.type === "lobby_state" && isLobby(message.payload)) {
            if (message.payload.code !== credential.code)
              throw new Error("wrong room");
            const arrivals = message.payload.players.filter(
              (player) => !previousPlayers.current.has(player.id),
            );
            previousPlayers.current = new Set(
              message.payload.players.map((player) => player.id),
            );
            if (arrivals.length > 0) {
              notify(
                `${arrivals.map((player) => player.name).join(", ")} joined the room.`,
                "info",
              );
            }
            retries = 0;
            lostAt = null;
            setLobby(message.payload);
            setGame(null);
            setConnection("connected");
            const share = new URL("/lobby", window.location.origin);
            share.searchParams.set("room", credential.code);
            setShareURL(share.toString());
          } else if (
            message.type === "game_state" &&
            isGameState(message.payload)
          ) {
            retries = 0;
            lostAt = null;
            setGame(message.payload);
            setConnection("connected");
          } else if (
            message.type === "error" &&
            typeof message.payload === "object" &&
            message.payload !== null &&
            "message" in message.payload &&
            typeof message.payload.message === "string"
          ) {
            notify(message.payload.message, "error");
          } else throw new Error("invalid message");
        } catch {
          notify("A room update could not be read. Please reconnect.", "error");
          ws.close();
        }
      };
      ws.onclose = (event: CloseEvent) => {
        if (heartbeat) clearInterval(heartbeat);
        if (stopped) return;
        // Only 1008 means the session ended. Any other close, including 1006 for a
        // refused upgrade or a sleeping host and 1013, keeps the seat and retries.
        const now = Date.now();
        lostAt ??= now;
        const delay =
          event.code === 1008
            ? null
            : nextRetryDelay(retries + 1, now - lostAt);
        setConnection(delay === null ? "disconnected" : "reconnecting");
        if (event.code === 1008) {
          remember(null);
          setCredential(null);
          setLobby(null);
          setSharedCode(null);
          window.history.replaceState(null, "", "/");
          notify(
            "Your room session ended. You can create or join a room again.",
            "error",
          );
        } else if (delay !== null) {
          retries += 1;
          timer = setTimeout(connect, delay);
        } else {
          notify(
            "Connection lost. Try reconnecting, or return home to join again.",
            "error",
          );
        }
      };
      ws.onerror = () => {
        if (!stopped) setConnection("disconnected");
      };
    };
    connect();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      if (heartbeat) clearInterval(heartbeat);
      if (socket.current === current) socket.current = null;
      current?.close();
    };
  }, [apiURL, credential, retry, notify]);

  async function enter(action: "create" | "join") {
    if (busy) return;
    const cleanName = name.trim();
    const cleanCode = code.trim().toUpperCase();
    if (!cleanName || Array.from(cleanName).length > 12) {
      notify("Enter a name with 1–12 characters.", "error");
      return;
    }
    if (action === "join" && !/^[A-Z2-9]{6}$/.test(cleanCode)) {
      notify("Enter the six-character room code.", "error");
      return;
    }
    setBusy(true);
    dismiss();
    try {
      accept(
        await intent(
          apiURL,
          action === "create" ? "/api/rooms" : `/api/rooms/${cleanCode}/join`,
          { name: cleanName },
        ),
      );
      notify(
        action === "create"
          ? "Room created! Invite your friends."
          : "Room joined!",
        action === "create" ? "success" : "info",
      );
    } catch (err) {
      setSharedCode(null);
      notify(
        err instanceof Error
          ? err.message
          : "Unable to reach the server. Try again.",
        "error",
      );
    } finally {
      setBusy(false);
    }
  }
  function send(message: ClientMessage) {
    if (
      socket.current?.readyState !== WebSocket.OPEN ||
      connection !== "connected"
    ) {
      notify("Wait for the room to reconnect.", "error");
      return;
    }
    dismiss();
    socket.current.send(JSON.stringify(message));
  }
  function leave() {
    if (socket.current?.readyState === WebSocket.OPEN)
      socket.current.send(
        JSON.stringify({
          type: "leave_room",
          payload: {},
        } satisfies ClientMessage),
      );
    remember(null);
    setCredential(null);
    setLobby(null);
    setSharedCode(null);
    setCode("");
    window.history.replaceState(null, "", "/");
    dismiss();
  }
  function reconnect() {
    dismiss();
    setRetry((v) => v + 1);
  }
  function retryRecovery() {
    if (!recovery) return;
    let saved: unknown = null;
    try {
      saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
    } catch {
      // Without storage the seat cannot be recovered; returning home is the way out.
    }
    if (
      typeof saved !== "object" ||
      saved === null ||
      !("code" in saved) ||
      saved.code !== recovery.code ||
      !("token" in saved) ||
      typeof saved.token !== "string"
    ) {
      abandonRecovery();
      return;
    }
    dismiss();
    void recoverSession(
      { code: recovery.code, token: saved.token },
      () => !mounted.current,
    );
  }
  function abandonRecovery() {
    remember(null);
    setRecovery(null);
    setSharedCode(null);
    setCode("");
    window.history.replaceState(null, "", "/");
    dismiss();
  }
  async function copyRoomLink() {
    try {
      await navigator.clipboard.writeText(shareURL);
      notify("Room link copied!", "success");
    } catch {
      notify("Unable to copy the room link. Please try again.", "error");
    }
  }
  if (!lobby && recovery) {
    return (
      <RoomRecovery
        recovery={recovery}
        onRetry={retryRecovery}
        onHome={abandonRecovery}
      />
    );
  }
  if (!lobby) {
    return (
      <>
        {onHome && <HomeHelp />}
        <RoomEntry
          name={name}
          code={code}
          busy={busy}
          onNameChange={setName}
          onCodeChange={setCode}
          onContinue={sharedCode ? () => void enter("join") : undefined}
          onEnter={(action) => void enter(action)}
        />
      </>
    );
  }

  return (
    <>
      <AudioController
        track={
          game
            ? sonkAudio(game)
            : {
                url: "/audio/songs/waiting.mp3",
                loop: true,
                key: "lobby",
              }
        }
      />
      {game ? (
        <>
          {/* Fixed, so that a brief drop does not shift the game. */}
          {connection === "reconnecting" && (
            <p
              role="status"
              className="fixed top-4 left-4 z-40 rounded-base border-2 border-border bg-background px-3 py-1 text-sm shadow-shadow"
            >
              Reconnecting…
            </p>
          )}
          {connection === "disconnected" && (
            <div className="fixed top-4 left-4 z-40 flex gap-2">
              <Button onClick={reconnect}>Reconnect</Button>
              <Button variant="neutral" onClick={leave}>
                Return home
              </Button>
            </div>
          )}
          <SonkGame
            state={game}
            players={lobby.players}
            youId={lobby.youId}
            ownerId={lobby.ownerId}
            onSend={send}
          />
        </>
      ) : (
        <LobbyView
          lobby={lobby}
          connection={connection}
          shareURL={shareURL}
          onCopyLink={() => void copyRoomLink()}
          onSend={send}
          onLeave={leave}
          onReconnect={reconnect}
        />
      )}
    </>
  );
}
