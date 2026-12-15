"use client";

import { useEffect, useRef, useState } from "react";
import type {
  ClientMessage,
  GamePrompt,
  GameState,
  Player,
} from "@/lib/protocol";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Countdown } from "./countdown";
import { playSoundEffect, zingerEffects } from "@/lib/sound-effects";
import { ZingerLogo } from "@/components/zinger-logo";

import {
  RevealScene,
  useVotingMotion,
  useVotingOpen,
  useVotingScene,
} from "./zinger-scene";
import { Intro, Scoreboard } from "./zinger-rounds";
import { INTRO_MS, phaseElapsed, resetCeremony } from "./motion";
import { Pop } from "./pop";
import { Slab } from "./slab";
import { GameOver } from "./zinger-podium";

/**
 * What a screen reader hears when the phase changes. Intros are covered by the round
 * line and the podium by its own status; snapshots within a phase leave the text alone.
 */
function phaseAnnouncement(state: GameState): string {
  switch (state.phase) {
    case "answering":
    case "final_answering":
      return "Write your answers";
    case "matchup_voting":
      return state.canVote
        ? "Vote for your favourite answer"
        : "Your answers are up for a vote";
    case "matchup_reveal":
      return "Matchup results";
    case "round_scoreboard":
      return "Round scores";
    case "final_voting":
      return "Final vote";
    case "final_reveal":
      return "Final results";
    default:
      return "";
  }
}

export function ZingerGame({
  state,
  youId,
  ownerId,
  players,
  onSend,
}: {
  state: GameState;
  youId: string;
  ownerId: string;
  players?: Player[];
  onSend: (message: ClientMessage) => void;
}) {
  // Avatar choices are locked during play; retain the starting roster for leavers.
  const [gamePlayers] = useState(players);
  const lastIntroRound = useRef<number | null>(null);
  useEffect(() => {
    if (
      (state.phase === "round_intro" || state.phase === "final_intro") &&
      lastIntroRound.current !== state.round
    ) {
      lastIntroRound.current = state.round;
      // A reconnect mid-intro has already missed the start; stay quiet.
      if (phaseElapsed(state, INTRO_MS) < 1000)
        playSoundEffect(zingerEffects.roundStart);
    }
    if (state.phase !== "game_over") resetCeremony();
    // Snapshots within a phase must not retrigger either effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.round]);
  const sendWithSound = (message: ClientMessage) => {
    if (
      [
        "update_vote",
        "cast_vote",
        "submit_final_votes",
        "submit_answer",
      ].includes(message.type)
    )
      playSoundEffect(zingerEffects.select);
    onSend(message);
  };
  const waiting = state.players.filter(
    (player) => player.connected && !player.finished,
  ).length;
  // Everyone has locked in: the server reveals after a beat, so show that, not a clock.
  const allIn =
    waiting === 0 && state.players.some((player) => player.connected);
  return (
    // Slam-ins start off-screen; clipping keeps them from creating horizontal scroll.
    // Phones take back page gutter for height; the side padding keeps the card shadow unclipped.
    // The game hangs from the top of the page instead of being centred, so a scene of another
    // height never moves the card. On phones the card fills the screen and the waiting line
    // and lobby button sit at its bottom, so they stay put while scenes swap above them.
    <div className="-mx-2 -my-6 flex flex-1 flex-col overflow-x-clip px-2 sm:m-0 sm:p-0">
      <main
        data-game-frame=""
        className="mx-auto flex w-full max-w-3xl flex-1 flex-col sm:block sm:flex-none sm:p-8"
      >
        <Card data-game-card="" className="flex-1 p-3 sm:flex-none sm:p-8">
          {/* One line. On phones the height is fixed, so the clock and the logo's
              transparent edges overhang it, and the right edge clears the audio button. */}
          <header className="-mb-3 flex h-8 items-center justify-between gap-4 pr-9 sm:mb-0 sm:h-20 sm:pr-0">
            <div className="flex items-center gap-2 sm:gap-4">
              <h1>
                <ZingerLogo compact />
              </h1>
              {/* One text node that outlives phases: announced once per round change. */}
              <p
                aria-live="polite"
                className="text-sm whitespace-nowrap text-muted-foreground sm:text-lg"
              >
                {`Round ${state.round}`}
              </p>
              {/* Phase changes are otherwise silent; out of the layout, so nothing moves. */}
              <p aria-live="polite" className="sr-only">
                {phaseAnnouncement(state)}
              </p>
            </div>
            {(["answering", "final_answering"].includes(state.phase) ||
              (state.phase === "final_voting" && !allIn)) && (
              <Countdown
                compact
                deadlineMs={state.deadlineMs}
                serverNowMs={state.serverNowMs}
              />
            )}
            {/* The head-to-head clock joins the header when voting opens, so nothing in the
                scene moves under a finger at that moment. */}
            {state.phase === "matchup_voting" && (
              <VotingClock key={state.matchupId} state={state} />
            )}
          </header>
          {(state.phase === "round_intro" || state.phase === "final_intro") && (
            <Intro state={state} />
          )}
          {(state.phase === "answering" ||
            state.phase === "final_answering") && (
            <Answering prompts={state.prompts ?? []} onSend={sendWithSound} />
          )}
          {state.phase === "matchup_voting" && (
            <MatchupVoting
              key={state.matchupId}
              state={state}
              onSend={sendWithSound}
            />
          )}
          {state.phase === "matchup_reveal" && (
            <RevealScene
              key={`reveal:${state.round}:${state.matchupId}`}
              state={state}
              players={gamePlayers}
            />
          )}
          {state.phase === "round_scoreboard" && (
            <Scoreboard state={state} title="Round scores" />
          )}
          {state.phase === "final_voting" && (
            <FinalVoting state={state} onSend={sendWithSound} />
          )}
          {state.phase === "final_reveal" && (
            <RevealScene
              key="final-reveal"
              state={state}
              players={gamePlayers}
            />
          )}
          {state.phase === "game_over" && (
            <GameOver state={state} players={gamePlayers} />
          )}
          {[
            "answering",
            "final_answering",
            "matchup_voting",
            "final_voting",
          ].includes(state.phase) && (
            // The slot is always there, so the line growing in never moves anything.
            <div
              data-waiting-slot=""
              className="mt-auto min-h-5 sm:mt-6"
              aria-live="polite"
            >
              {waiting > 0 ? (
                <Pop
                  as="p"
                  bump={waiting}
                  className="text-sm text-muted-foreground"
                >
                  Waiting on {waiting} {waiting === 1 ? "player" : "players"}
                </Pop>
              ) : (
                allIn &&
                state.phase === "final_voting" && (
                  <Pop as="p" className="text-sm font-heading">
                    All votes are in! Here come the results…
                  </Pop>
                )
              )}
            </div>
          )}
          {state.phase === "game_over" && youId === ownerId && (
            <Button
              className="mt-auto sm:mt-0"
              onClick={() => onSend({ type: "return_to_lobby", payload: {} })}
            >
              Return to lobby
            </Button>
          )}
        </Card>
      </main>
    </div>
  );
}

function FinalVoting({
  state,
  onSend,
}: {
  state: GameState;
  onSend: (message: ClientMessage) => void;
}) {
  const [draft, setSelected] = useState<string[]>(
    state.selectedAnswerIds ?? [],
  );
  const selected = state.voteSubmitted
    ? (state.selectedAnswerIds ?? [])
    : draft;
  const max = state.maxPicks ?? 0;
  if (max === 0)
    return (
      <p className="py-10 text-center text-xl font-heading">
        No eligible answers. You’re ready.
      </p>
    );
  return (
    <section data-scene="final-voting">
      <h2 className="text-xl font-heading sm:text-2xl">
        Distribute {max} votes
      </h2>
      <p className="mt-1 text-sm text-muted-foreground sm:text-base">
        Click an answer again to add another vote.
      </p>
      <p className="mt-1 text-sm text-muted-foreground sm:text-base">
        Selected {selected.length}/{max}
      </p>
      {/* Two columns on phones once there are many answers, so none need scrolling. */}
      <div
        className={`mt-3 grid gap-2 sm:grid-cols-2 sm:gap-3 ${(state.answers?.length ?? 0) > 4 ? "grid-cols-2" : "grid-cols-1"}`}
      >
        {state.answers?.map((answer) => {
          const active = selected.includes(answer.id);
          return (
            <Button
              key={answer.id}
              aria-pressed={active}
              disabled={state.voteSubmitted}
              variant={active ? "default" : "neutral"}
              className="h-auto min-h-14 flex-col gap-0.5 p-2 text-sm whitespace-normal break-words sm:min-h-20 sm:p-4 sm:text-base"
              onClick={() => {
                if (selected.length >= max) return;
                playSoundEffect(zingerEffects.select);
                setSelected((current) => [...current, answer.id]);
              }}
            >
              {answer.text}
              <span className="text-xs sm:text-sm">
                {selected.filter((id) => id === answer.id).length} votes
              </span>
            </Button>
          );
        })}
      </div>
      {/* The controls own a reserved slot, so they appear without moving anything. */}
      <div className="mt-3 min-h-11">
        {state.voteSubmitted ? (
          <Pop as="p" className="text-center font-heading" role="status">
            Votes locked in
          </Pop>
        ) : (
          selected.length > 0 && (
            <div className="flex gap-3">
              <Button
                variant="neutral"
                className="flex-1"
                onClick={() => setSelected([])}
              >
                Clear
              </Button>
              {selected.length === max && (
                <Button
                  className="flex-1"
                  onClick={() =>
                    onSend({
                      type: "submit_final_votes",
                      payload: { answerIds: selected },
                    })
                  }
                >
                  Submit votes
                </Button>
              )}
            </div>
          )
        )}
      </div>
    </section>
  );
}

function VotingClock({ state }: { state: GameState }) {
  const open = useVotingOpen(state);
  // Mounted with the scene, so the clock keeps the server offset of the scene's snapshot.
  return (
    <div hidden={!open} className={open ? "flex shrink-0" : undefined}>
      <Countdown
        compact
        deadlineMs={state.deadlineMs}
        serverNowMs={state.serverNowMs}
      />
    </div>
  );
}

function MatchupVoting({
  state,
  onSend,
}: {
  state: GameState;
  onSend: (message: ClientMessage) => void;
}) {
  const scene = useVotingScene(state);
  const { stage } = scene;
  const root = useRef<HTMLElement>(null);
  useVotingMotion(root, scene);
  const [draft, setSelected] = useState<string | null>(
    state.selectedAnswerIds?.[0] ?? null,
  );
  const selected = state.voteSubmitted
    ? (state.selectedAnswerIds?.[0] ?? null)
    : draft;
  return (
    <section ref={root} data-scene="voting">
      <h2
        data-prompt=""
        className={`font-heading ${stage === 0 ? "scene-question-large" : "text-center text-xl"}`}
      >
        {state.prompt?.text}
      </h2>
      <div className="mt-3 grid gap-3 sm:mt-5 sm:grid-cols-2 sm:gap-4">
        {state.answers?.map(
          (answer, index) =>
            stage > index && (
              <Slab key={answer.id} data-answer={index} keep={false}>
                <Button
                  variant={selected === answer.id ? "default" : "neutral"}
                  aria-pressed={selected === answer.id}
                  disabled={stage < 3 || !state.canVote || state.voteSubmitted}
                  className="h-auto min-h-20 w-full whitespace-normal break-words p-3 text-base sm:min-h-28 sm:p-5 sm:text-lg"
                  onClick={() => {
                    setSelected(answer.id);
                    onSend({
                      type: "update_vote",
                      payload: {
                        matchupId: state.matchupId ?? "",
                        answerId: answer.id,
                      },
                    });
                  }}
                >
                  {answer.text}
                </Button>
              </Slab>
            ),
        )}
      </div>
      {/* One reserved slot below the answers for the action or its outcome, so nothing
          that arrives here pushes the answers or the waiting line. */}
      <div data-action-slot="" className="mt-5 min-h-11">
        {stage === 3 && selected && !state.voteSubmitted && state.canVote && (
          <Pop>
            <Button
              className="w-full"
              onClick={() =>
                onSend({
                  type: "cast_vote",
                  payload: {
                    matchupId: state.matchupId ?? "",
                    answerId: selected,
                  },
                })
              }
            >
              Submit vote
            </Button>
          </Pop>
        )}
        {state.voteSubmitted && (
          <Pop
            as="p"
            className="py-2.5 text-center font-heading"
            aria-live="polite"
          >
            Vote locked in
          </Pop>
        )}
        {stage === 3 && !state.canVote && (
          <Pop as="p" className="py-2.5 text-center">
            Your matchup. The other players are voting.
          </Pop>
        )}
      </div>
    </section>
  );
}

function Answering({
  prompts,
  onSend,
}: {
  prompts: GamePrompt[];
  onSend: (message: ClientMessage) => void;
}) {
  const nextIndex = prompts.findIndex((prompt) => !prompt.submitted);
  if (nextIndex === -1) {
    return (
      <p role="status">All answers submitted. Waiting for the other players…</p>
    );
  }
  const prompt = prompts[nextIndex];
  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground" aria-live="polite">
        Question {nextIndex + 1} of {prompts.length}
      </p>
      <AnswerEditor
        key={prompt.id}
        prompt={prompt}
        onSend={onSend}
        takeFocus={nextIndex > 0}
      />
    </div>
  );
}

function AnswerEditor({
  prompt,
  onSend,
  takeFocus = false,
}: {
  prompt: GamePrompt;
  onSend: (message: ClientMessage) => void;
  /** Move focus here when the previous answer's editor took it away with it. */
  takeFocus?: boolean;
}) {
  const [text, setText] = useState(prompt.draft ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // Only when focus fell to the page, so it never jumps out of another control.
    // Browsers may still report the removed element until their focus fixup runs.
    const active = document.activeElement;
    const lost = !active || active === document.body || !active.isConnected;
    if (takeFocus && lost) input.current?.focus();
  }, [takeFocus]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const submit = () => {
    if (prompt.submitted || text.trim().length === 0) return;
    if (timer.current) clearTimeout(timer.current);
    onSend({
      type: "submit_answer",
      payload: { promptId: prompt.id, text },
    });
  };
  const update = (raw: string) => {
    const value = Array.from(raw.replace(/[\r\n\u2028\u2029]/g, ""))
      .slice(0, 45)
      .join("");
    setText(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(
      () =>
        onSend({
          type: "update_draft",
          payload: { promptId: prompt.id, text: value },
        }),
      250,
    );
  };
  return (
    // A form, so Enter in the box submits like any single-field form.
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label className="block font-heading" htmlFor={`answer-${prompt.id}`}>
        {prompt.text}
      </label>
      <input
        ref={input}
        type="text"
        id={`answer-${prompt.id}`}
        value={text}
        disabled={prompt.submitted}
        maxLength={90}
        onChange={(event) => update(event.target.value)}
        className="mt-2 w-full rounded-base border-2 border-border bg-input-background p-3 focus-visible:outline-2 focus-visible:outline-offset-2"
      />
      <div className="mt-2 flex items-center justify-between">
        <span className="text-sm text-muted-foreground">
          {Array.from(text).length}/45
        </span>
        <Button
          type="submit"
          disabled={prompt.submitted || text.trim().length === 0}
        >
          {prompt.submitted ? "Submitted" : "Submit answer"}
        </Button>
      </div>
    </form>
  );
}
