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

import { RevealScene, useVotingMotion, useVotingScene } from "./zinger-scene";
import { Intro, Scoreboard } from "./zinger-rounds";
import { INTRO_MS, phaseElapsed, resetCeremony } from "./motion";
import { Pop } from "./pop";
import { Slab } from "./slab";
import { GameOver } from "./zinger-podium";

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
  return (
    // Slam-ins start off-screen; clipping keeps them from creating horizontal scroll.
    <div className="overflow-x-clip">
      <main className="mx-auto w-full max-w-3xl p-4 sm:p-8">
        <Card className="p-5 sm:p-8">
          <header className="mb-6 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm text-muted-foreground">
                Round {state.round}
              </p>
              <h1>
                <ZingerLogo />
              </h1>
            </div>
            {["answering", "final_answering", "final_voting"].includes(
              state.phase,
            ) && (
              <Countdown
                deadlineMs={state.deadlineMs}
                serverNowMs={state.serverNowMs}
              />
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
            <div className="mt-6 min-h-5" aria-live="polite">
              {waiting > 0 && (
                <Pop
                  as="p"
                  bump={waiting}
                  className="text-sm text-muted-foreground"
                >
                  Waiting on {waiting} {waiting === 1 ? "player" : "players"}
                </Pop>
              )}
            </div>
          )}
          {state.phase === "game_over" && youId === ownerId && (
            <Button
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
    <section className="pb-24">
      <h2 className="text-2xl font-heading">Distribute {max} votes</h2>
      <p className="mt-2 text-muted-foreground">
        Click an answer again to add another vote.
      </p>
      <p className="mt-2 text-muted-foreground">
        Selected {selected.length}/{max}
      </p>
      <div className="mt-5 grid gap-3">
        {state.answers?.map((answer) => {
          const active = selected.includes(answer.id);
          return (
            <Button
              key={answer.id}
              aria-pressed={active}
              disabled={state.voteSubmitted}
              variant={active ? "default" : "neutral"}
              className="h-auto min-h-20 whitespace-normal p-4"
              onClick={() => {
                if (selected.length >= max) return;
                playSoundEffect(zingerEffects.select);
                setSelected((current) => [...current, answer.id]);
              }}
            >
              {answer.text}
              <span className="ml-2">
                {selected.filter((id) => id === answer.id).length} votes
              </span>
            </Button>
          );
        })}
      </div>
      {state.voteSubmitted ? (
        <Pop as="p" className="mt-5 text-center font-heading" role="status">
          Votes locked in
        </Pop>
      ) : (
        selected.length > 0 && (
          <div className="fixed inset-x-0 bottom-0 z-10 mx-auto flex max-w-3xl gap-3 border-t-2 border-border bg-secondary-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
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
    </section>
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
      <div
        hidden={stage !== 3}
        className={stage === 3 ? "mt-3 flex justify-end" : "hidden"}
      >
        <Countdown
          deadlineMs={state.deadlineMs}
          serverNowMs={state.serverNowMs}
        />
      </div>
      {stage === 3 && !state.canVote && (
        <Pop as="p" className="mt-3">
          Your matchup. The other players are voting.
        </Pop>
      )}
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {state.answers?.map(
          (answer, index) =>
            stage > index && (
              <Slab key={answer.id} data-answer={index} keep={false}>
                <Button
                  variant={selected === answer.id ? "default" : "neutral"}
                  aria-pressed={selected === answer.id}
                  disabled={stage < 3 || !state.canVote || state.voteSubmitted}
                  className="h-auto min-h-28 w-full whitespace-normal p-5 text-lg"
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
      {stage === 3 && selected && !state.voteSubmitted && state.canVote && (
        <Pop className="mt-5">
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
          className="mt-4 text-center font-heading"
          aria-live="polite"
        >
          Vote locked in
        </Pop>
      )}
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
      <AnswerEditor key={prompt.id} prompt={prompt} onSend={onSend} />
    </div>
  );
}

function AnswerEditor({
  prompt,
  onSend,
}: {
  prompt: GamePrompt;
  onSend: (message: ClientMessage) => void;
}) {
  const [text, setText] = useState(prompt.draft ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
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
    <section>
      <label className="block font-heading" htmlFor={`answer-${prompt.id}`}>
        {prompt.text}
      </label>
      <input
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
          disabled={prompt.submitted || text.trim().length === 0}
          onClick={() => {
            if (timer.current) clearTimeout(timer.current);
            onSend({
              type: "submit_answer",
              payload: { promptId: prompt.id, text },
            });
          }}
        >
          {prompt.submitted ? "Submitted" : "Submit answer"}
        </Button>
      </div>
    </section>
  );
}
