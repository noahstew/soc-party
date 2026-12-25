"use client";

import { useEffect, useRef, useState } from "react";
import type {
  ClientMessage,
  ForgeryAnswer,
  ForgeryState,
  GamePlayer,
  Player,
} from "@/lib/protocol";
import { PlayerAvatar } from "@/components/player-avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { playSoundEffect, sonkEffects } from "@/lib/sound-effects";
import { AnswerEditor } from "./answer-editor";
import { Countdown } from "./countdown";
import {
  gsap,
  INTRO_MS,
  jolt,
  phaseElapsed,
  resetCeremony,
  slam,
  useCueStage,
  useGSAP,
  useReducedMotion,
} from "./motion";
import { Pop } from "./pop";
import { Slab } from "./slab";
import { GameOver } from "./sonk-podium";
import { Scoreboard } from "./sonk-rounds";

/** Server phase length (forgery.Config). The intro and scoreboard match sonk's. */
const REVEAL_MS = 12000;

type Send = (message: ClientMessage) => void;

/** What a screen reader hears when the phase changes. The podium has its own status. */
function phaseAnnouncement(state: ForgeryState, target: string, you: boolean) {
  switch (state.phase) {
    case "round_intro":
      return you ? "This round is about you" : `This round is about ${target}`;
    case "answering":
      return you ? "Write your real answer" : `Fake ${target}’s answer`;
    case "voting":
      return you
        ? "The others are voting"
        : `Vote for the answer ${target} really wrote`;
    case "reveal":
      return "Round results";
    case "round_skipped":
      return "Round skipped";
    case "round_scoreboard":
      return "Scores";
    default:
      return "";
  }
}

export function ForgeryGame({
  state,
  youId,
  ownerId,
  players,
  onSend,
}: {
  state: ForgeryState;
  youId: string;
  ownerId: string;
  players?: Player[];
  onSend: Send;
}) {
  // Avatar choices are locked during play; retain the starting roster for leavers.
  const [roster] = useState(players);
  const lastIntroRound = useRef<number | null>(null);
  useEffect(() => {
    if (
      state.phase === "round_intro" &&
      lastIntroRound.current !== state.round
    ) {
      lastIntroRound.current = state.round;
      // A reconnect mid-intro has already missed the start; stay quiet.
      if (phaseElapsed(state, INTRO_MS) < 1000)
        playSoundEffect(sonkEffects.roundStart);
    }
    if (state.phase !== "game_over") resetCeremony();
    // Snapshots within a phase must not retrigger either effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.round]);
  const target = state.players.find((player) => player.id === state.targetId);
  const targetName = target?.name ?? "the player";
  const youAreTarget = state.targetId === youId;
  const waiting = state.players.filter(
    (player) => player.connected && !player.finished,
  ).length;
  const timed = state.phase === "answering" || state.phase === "voting";
  const send: Send = (message) => {
    if (message.type !== "update_draft") playSoundEffect(sonkEffects.select);
    onSend(message);
  };
  return (
    // The same frame as sonk: it fills a phone screen and hangs from the top elsewhere.
    <div className="-mx-2 -my-6 flex flex-1 flex-col overflow-x-clip px-2 sm:m-0 sm:p-0">
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col sm:block sm:flex-none sm:p-8">
        <Card className="flex-1 p-3 sm:flex-none sm:p-8">
          <header className="flex h-8 items-center justify-between gap-4 pr-9 sm:h-20 sm:pr-0">
            <div className="flex items-baseline gap-2 sm:gap-4">
              <h1 className="text-xl font-heading sm:text-4xl">Forgery</h1>
              {state.phase !== "game_over" && (
                <p className="text-sm whitespace-nowrap text-muted-foreground sm:text-lg">
                  Round {state.round} of {state.rounds}
                </p>
              )}
              <p aria-live="polite" className="sr-only">
                {phaseAnnouncement(state, targetName, youAreTarget)}
              </p>
            </div>
            {timed && (
              <Countdown
                key={`${state.phase}:${state.round}`}
                compact
                deadlineMs={state.deadlineMs}
                serverNowMs={state.serverNowMs}
              />
            )}
          </header>
          {state.phase === "round_intro" && (
            <Intro
              key={state.round}
              state={state}
              target={target}
              avatarId={roster?.find((p) => p.id === state.targetId)?.avatarId}
              youAreTarget={youAreTarget}
            />
          )}
          {state.phase === "answering" && state.prompt && (
            <section data-scene="answering" className="space-y-4">
              <p className="rounded-base border-2 border-border bg-secondary px-3 py-2 font-heading">
                {youAreTarget
                  ? "This one is about you. Tell the truth!"
                  : `Answer as ${targetName}. Fool everyone!`}
              </p>
              {state.prompt.submitted ? (
                <p role="status">
                  Answer locked in. Waiting for the other players…
                </p>
              ) : (
                <AnswerEditor
                  key={state.prompt.id}
                  prompt={state.prompt}
                  onSend={send}
                />
              )}
            </section>
          )}
          {state.phase === "voting" && (
            <Voting
              key={state.matchupId}
              state={state}
              targetName={targetName}
              onSend={send}
            />
          )}
          {state.phase === "reveal" && (
            <Reveal
              key={state.matchupId}
              state={state}
              youId={youId}
              targetName={targetName}
              roster={roster}
            />
          )}
          {state.phase === "round_skipped" && (
            <section data-scene="skipped" className="py-10 text-center">
              <h2 className="text-2xl font-heading sm:text-3xl">
                Round skipped
              </h2>
              <p className="mt-3 text-lg">{state.prompt?.text}</p>
              <p className="mt-3">
                {youAreTarget
                  ? "You didn’t answer in time."
                  : target?.left
                    ? `${targetName} left the game.`
                    : `${targetName} didn’t answer in time.`}{" "}
                No points this round.
              </p>
            </section>
          )}
          {state.phase === "round_scoreboard" && (
            <Scoreboard state={state} title="Scores" />
          )}
          {state.phase === "game_over" && (
            <GameOver state={state} players={roster} />
          )}
          {timed && (
            // The slot is always there, so the line growing in never moves anything.
            <div className="mt-auto min-h-5 sm:mt-6" aria-live="polite">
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

function Intro({
  state,
  target,
  avatarId,
  youAreTarget,
}: {
  state: ForgeryState;
  target?: GamePlayer;
  avatarId?: number;
  youAreTarget: boolean;
}) {
  const root = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  // Entrances that finished before we mounted (a reconnect) are not replayed.
  const [elapsed] = useState(() => phaseElapsed(state, INTRO_MS));
  useGSAP(
    () => {
      if (reduced || elapsed >= 1000) return;
      const [stamp] = gsap.utils.selector(root)("[data-stamp]");
      const tl = gsap.timeline();
      slam(tl, stamp, 0.1, {
        from: { scaleX: 2.6, scaleY: 2.6, rotation: -12 },
        drop: 0.18,
        origin: "50% 50%",
        rest: -2,
      });
      jolt(tl, stamp, 0.28, 7);
    },
    { scope: root },
  );
  return (
    <section ref={root} data-scene="intro" className="py-8 text-center">
      <h2 className="text-xl font-heading">This round is about</h2>
      {avatarId && target && (
        <div className="mx-auto mt-4 size-24">
          <PlayerAvatar avatarId={avatarId} name={target.name} />
        </div>
      )}
      <Slab data-stamp="" className="mt-4 inline-block max-w-full">
        <p className="rounded-base border-2 border-border bg-main px-4 py-3 text-4xl font-heading break-words text-main-foreground sm:px-6 sm:text-5xl">
          {youAreTarget ? "You!" : target?.name}
        </p>
      </Slab>
      <p className="mt-6">
        {youAreTarget
          ? "Answer honestly. You score when they spot it."
          : "Fake their answer, then find the real one."}
      </p>
    </section>
  );
}

/** Two columns on phones once there are many answers, so none need scrolling. */
const answerGrid = (answers: ForgeryAnswer[]) =>
  `mt-3 grid gap-2 sm:grid-cols-2 sm:gap-3 ${answers.length > 4 ? "grid-cols-2" : "grid-cols-1"}`;

function Voting({
  state,
  targetName,
  onSend,
}: {
  state: ForgeryState;
  targetName: string;
  onSend: Send;
}) {
  const [draft, setDraft] = useState(state.selectedAnswerId ?? null);
  const selected = state.voteSubmitted
    ? (state.selectedAnswerId ?? null)
    : draft;
  const answers = state.answers ?? [];
  const vote = (type: "update_vote" | "cast_vote", answerId: string) =>
    onSend({
      type,
      payload: { matchupId: state.matchupId ?? "", answerId },
    });
  return (
    <section data-scene="voting">
      <h2 className="text-xl font-heading sm:text-2xl">{state.prompt?.text}</h2>
      <p className="mt-1 text-sm text-muted-foreground sm:text-base">
        {state.canVote
          ? `Which answer did ${targetName} really write?`
          : "Keep a straight face while they look for your answer."}
      </p>
      <div className={answerGrid(answers)}>
        {answers.map((answer) => (
          <Button
            key={answer.id}
            aria-pressed={selected === answer.id}
            disabled={!state.canVote || state.voteSubmitted || answer.own}
            variant={selected === answer.id ? "default" : "neutral"}
            // The target only reads these, so theirs are not faded.
            className={`h-auto min-h-14 flex-col gap-0.5 p-2 text-sm whitespace-normal [overflow-wrap:anywhere] sm:min-h-20 sm:p-4 sm:text-base ${state.canVote ? "" : "disabled:opacity-100 data-disabled:opacity-100"}`}
            onClick={() => {
              setDraft(answer.id);
              vote("update_vote", answer.id);
            }}
          >
            {answer.text}
            {answer.own && <span className="text-xs">Your answer</span>}
          </Button>
        ))}
      </div>
      {/* One reserved slot, so nothing that arrives here moves the answers. */}
      <div className="mt-3 min-h-11">
        {state.voteSubmitted ? (
          <Pop as="p" role="status" className="py-2.5 text-center font-heading">
            Vote locked in
          </Pop>
        ) : (
          state.canVote &&
          selected && (
            <Pop>
              <Button
                className="w-full"
                onClick={() => vote("cast_vote", selected)}
              >
                Submit vote
              </Button>
            </Pop>
          )
        )}
      </div>
    </section>
  );
}

/** The recipient's own result, in one line. */
function outcome(state: ForgeryState, youId: string): string {
  const answers = state.answers ?? [];
  const real = answers.find((answer) => answer.real);
  const picked = answers.find((answer) => answer.id === state.selectedAnswerId);
  if (youId === state.targetId) {
    if (answers.length < 2) return "Nobody else had a different answer.";
    const votes = real?.votes ?? 0;
    if (votes === 0) return "Nobody spotted your answer.";
    return `${votes} ${votes === 1 ? "player" : "players"} spotted your answer.`;
  }
  if (real?.own)
    return "You wrote the real answer! You score for that instead of your vote.";
  if (answers.length < 2) return "There was no fake to vote on.";
  if (!picked) return "You didn’t vote.";
  if (picked.real) return "You spotted the real answer!";
  const forgers = picked.authors?.map((author) => author.name).join(" and ");
  return `Fooled by ${forgers}!`;
}

function Reveal({
  state,
  youId,
  targetName,
  roster = [],
}: {
  state: ForgeryState;
  youId: string;
  targetName: string;
  roster?: Player[];
}) {
  // Votes, then the forgers, then the real answer with the points.
  const { stage } = useCueStage(
    [
      { at: 500, sound: sonkEffects.revealVotes },
      { at: 2000, sound: sonkEffects.revealAnswer },
      { at: 4000, sound: sonkEffects.addPoints },
    ],
    phaseElapsed(state, REVEAL_MS),
  );
  const answers = state.answers ?? [];
  const points = state.players.find((p) => p.id === youId)?.roundDelta ?? 0;
  return (
    <section data-scene="reveal">
      <h2 className="text-xl font-heading sm:text-2xl">{state.prompt?.text}</h2>
      <ul className={answerGrid(answers)}>
        {answers.map((answer) => {
          const votes = answer.votes ?? 0;
          const named = stage >= (answer.real ? 3 : 2);
          return (
            <li
              key={answer.id}
              data-real={named && answer.real ? "" : undefined}
              className={`flex flex-col gap-1 rounded-base border-2 border-border p-2 text-sm sm:p-4 sm:text-base ${named && answer.real ? "bg-main text-main-foreground" : "bg-secondary-background"}`}
            >
              {/* Rows are reserved from the start, so stages never grow the card. */}
              <div className="flex min-h-5 flex-wrap items-center justify-between gap-x-2 text-xs sm:text-sm">
                <span className="font-heading">
                  {named && (
                    <Pop as="span" className="inline-block">
                      {answer.real ? "Real answer" : "Fake"}
                    </Pop>
                  )}
                </span>
                {stage >= 1 && (
                  <Pop as="span" className="inline-block">
                    {votes} {votes === 1 ? "vote" : "votes"}
                  </Pop>
                )}
              </div>
              <p className="font-heading [overflow-wrap:anywhere]">
                {answer.text}
              </p>
              <ul className="mt-auto space-y-1">
                {answer.authors?.map((author) => {
                  const player = roster.find((p) => p.id === author.id);
                  return (
                    <li
                      key={author.id}
                      className="flex min-h-7 items-center gap-1.5 text-xs sm:text-sm"
                    >
                      {named && (
                        <>
                          {player && (
                            <span className="size-7 shrink-0">
                              <PlayerAvatar
                                avatarId={player.avatarId}
                                name={author.name}
                              />
                            </span>
                          )}
                          <span className="min-w-0 break-words">
                            {author.name}
                          </span>
                          {stage >= 3 && (
                            <Pop
                              as="span"
                              className="ml-auto inline-block font-heading"
                            >
                              +{author.points}
                            </Pop>
                          )}
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 min-h-16 text-center" aria-live="polite">
        {stage >= 3 && (
          <Pop>
            <p className="font-heading">{outcome(state, youId)}</p>
            <p className="mt-1">You earned +{points} this round.</p>
            <p className="sr-only">
              {targetName} really wrote:{" "}
              {answers.find((answer) => answer.real)?.text}
            </p>
          </Pop>
        )}
      </div>
    </section>
  );
}
