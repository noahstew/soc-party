import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { gsap, resetCeremony } from "./motion";
import { GameOver } from "./zinger-podium";
import { ZingerGame } from "./zinger-game";
import { RevealScene } from "./zinger-scene";
import { Intro, Scoreboard } from "./zinger-rounds";
import type { GameState, Player } from "@/lib/protocol";
import { SOUND_EFFECT_EVENT, zingerEffects } from "@/lib/sound-effects";

const confetti = vi.hoisted(() => {
  const fire = Object.assign(vi.fn(), { reset: vi.fn() });
  return { fire, create: vi.fn(() => fire) };
});
vi.mock("canvas-confetti", () => ({ default: { create: confetti.create } }));

const sound = vi.fn();
beforeEach(() => window.addEventListener(SOUND_EFFECT_EVENT, sound));
afterEach(() => {
  window.removeEventListener(SOUND_EFFECT_EVENT, sound);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const reduceMotion = (reduce: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduce && query.includes("prefers-reduced-motion"),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
// Every GSAP timeline or tween still alive, including those inside React contexts.
const live = () => gsap.globalTimeline.getChildren(true, true, true);
const roots = () => gsap.globalTimeline.getChildren(false, false, true);

const players: Player[] = [
  { id: "p", name: "Alex", avatarId: 4, connected: true },
  { id: "q", name: "Blair", avatarId: 5, connected: true },
];
/** A reveal snapshot `elapsed` ms into the 7-second phase. */
const reveal = (
  votes: [number, number],
  {
    elapsed = 0,
    bonus = 0,
    phase = "matchup_reveal" as GameState["phase"],
  } = {},
): GameState => ({
  phase,
  round: 1,
  multiplierPermille: 1000,
  serverNowMs: 10000,
  deadlineMs: 10000 + 7000 - elapsed,
  players: [],
  prompt: { id: "q", text: "Worst superpower", submitted: false },
  answers: [
    {
      id: "a",
      text: "Left",
      authorId: "p",
      author: "Alex",
      votes: votes[0],
      points: votes[0] * 100,
      bonus,
    },
    {
      id: "b",
      text: "Right",
      authorId: "q",
      author: "Blair",
      votes: votes[1],
      points: votes[1] * 100,
    },
  ],
});
const outcomes = () =>
  Array.from(document.querySelectorAll("[data-card]")).map((card) =>
    card.getAttribute("data-outcome"),
  );
const sounds = () => sound.mock.calls.map(([event]) => event.detail);

it("poses the winner forward and the loser back; ties and cues stay put", () => {
  vi.useFakeTimers();
  reduceMotion(false);
  const { unmount } = render(
    <RevealScene state={reveal([2, 1])} players={players} />,
  );
  expect(outcomes()).toEqual([null, null]);
  act(() => vi.advanceTimersByTime(2500));
  expect(outcomes()).toEqual(["winner", "loser"]);
  unmount();
  const tie = render(<RevealScene state={reveal([1, 1])} players={players} />);
  act(() => vi.advanceTimersByTime(2500));
  expect(outcomes()).toEqual(["tie", "tie"]);
  expect(screen.getAllByText("+100 points")).toHaveLength(2);
  tie.unmount();
});

it("stamps a clean sweep with square confetti once, and never on a tie", () => {
  vi.useFakeTimers();
  reduceMotion(false);
  render(
    <RevealScene state={reveal([3, 0], { bonus: 300 })} players={players} />,
  );
  expect(screen.queryByText(/Clean sweep/)).toBeNull();
  act(() => vi.advanceTimersByTime(2500));
  expect(screen.getByText("Clean sweep! +300")).toBeInTheDocument();
  expect(outcomes()).toEqual(["winner", "loser"]);
  // The stamp lands first; the burst follows it inside the same timeline.
  expect(confetti.fire).not.toHaveBeenCalled();
  for (const timeline of roots()) timeline.progress(1);
  expect(confetti.fire).toHaveBeenCalledTimes(1);
  expect(confetti.fire.mock.calls[0][0]).toMatchObject({ shapes: ["square"] });
});

it("shows the same information in the same order with no motion or confetti when reduced", () => {
  vi.useFakeTimers();
  reduceMotion(true);
  render(
    <RevealScene state={reveal([3, 0], { bonus: 300 })} players={players} />,
  );
  act(() => vi.advanceTimersByTime(500));
  expect(screen.getByText("3 votes")).toBeVisible();
  expect(screen.queryByText("Alex")).toBeNull();
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.getByText("Alex")).toBeVisible();
  expect(screen.queryByText("+300 points")).toBeNull();
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.getByText("+300 points")).toBeVisible();
  expect(screen.getByText("Clean sweep! +300")).toBeVisible();
  expect(sounds()).toEqual([
    zingerEffects.revealVotes,
    zingerEffects.addPoints,
  ]);
  expect(live()).toHaveLength(0);
  expect(confetti.create).not.toHaveBeenCalled();
  expect(document.querySelector("[data-card]")).not.toHaveStyle({
    transform: "scale(1.05)",
  });
  expect(
    document.querySelector("[data-card]")?.getAttribute("style"),
  ).toBeNull();
});

it("does not replay entrances, sounds or confetti when snapshots arrive", () => {
  vi.useFakeTimers();
  reduceMotion(false);
  const { rerender } = render(
    <RevealScene state={reveal([3, 0], { bonus: 300 })} players={players} />,
  );
  act(() => vi.advanceTimersByTime(2500));
  for (const timeline of roots()) timeline.progress(1);
  const calls = [
    sound.mock.calls.length,
    confetti.fire.mock.calls.length,
    roots().length,
  ];
  for (let tick = 1; tick <= 3; tick++)
    rerender(
      <RevealScene
        state={{
          ...reveal([3, 0], { bonus: 300, elapsed: 2500 + tick * 1000 }),
          serverNowMs: 10000 + tick * 1000,
        }}
        players={players}
      />,
    );
  expect([
    sound.mock.calls.length,
    confetti.fire.mock.calls.length,
    roots().length,
  ]).toEqual(calls);
});

it("skips entrances already past when mounting mid-scene after a reconnect", () => {
  vi.useFakeTimers();
  reduceMotion(false);
  render(
    <RevealScene
      state={reveal([3, 0], { bonus: 300, elapsed: 4000 })}
      players={players}
    />,
  );
  expect(screen.getByText("Clean sweep! +300")).toBeVisible();
  expect(screen.getByAltText("Alex avatar")).toBeInTheDocument();
  expect(outcomes()).toEqual(["winner", "loser"]);
  act(() => vi.advanceTimersByTime(10000));
  expect(sound).not.toHaveBeenCalled();
  expect(confetti.fire).not.toHaveBeenCalled();
  expect(roots()).toHaveLength(0);
});

it("kills timelines, timers and confetti when the scene is left", () => {
  vi.useFakeTimers();
  reduceMotion(false);
  const { unmount } = render(
    <RevealScene state={reveal([3, 0], { bonus: 300 })} players={players} />,
  );
  act(() => vi.advanceTimersByTime(2500));
  expect(live().length).toBeGreaterThan(0);
  for (const timeline of roots()) timeline.progress(0.2);
  unmount();
  expect(live()).toHaveLength(0);
  act(() => vi.advanceTimersByTime(5000));
  expect(confetti.fire).not.toHaveBeenCalled();

  const early = render(
    <RevealScene state={reveal([3, 0])} players={players} />,
  );
  early.unmount();
  act(() => vi.advanceTimersByTime(5000));
  expect(sound).toHaveBeenCalledTimes(2); // only the two cues from the first run
});

it("resets confetti on leaving after it has fired", () => {
  vi.useFakeTimers();
  reduceMotion(false);
  const { unmount } = render(
    <RevealScene state={reveal([3, 0], { bonus: 300 })} players={players} />,
  );
  act(() => vi.advanceTimersByTime(2500));
  for (const timeline of roots()) timeline.progress(1);
  expect(confetti.fire).toHaveBeenCalled();
  unmount();
  expect(confetti.fire.reset).toHaveBeenCalled();
});

const intro = (elapsed = 0): GameState => ({
  phase: "round_intro",
  round: 2,
  multiplierPermille: 1500,
  serverNowMs: 0,
  deadlineMs: 4000 - elapsed,
  players: [],
});

it("stamps the round, then shows the multiplier badge, in the same order when reduced", () => {
  vi.useFakeTimers();
  reduceMotion(true);
  render(<Intro state={intro()} />);
  expect(screen.getByText("Round 2")).toBeVisible();
  expect(screen.getByText("1.5x points")).not.toBeVisible();
  expect(live().length).toBeGreaterThan(0);
  for (const timeline of roots()) timeline.progress(1);
  expect(screen.getByText("1.5x points")).toBeVisible();
  expect(
    document.querySelector("[data-stamp]")?.getAttribute("style"),
  ).toBeNull();
});

it("slams the intro stamp in and skips it when mounted late", () => {
  reduceMotion(false);
  const fresh = render(<Intro state={intro()} />);
  expect(roots().length).toBeGreaterThan(0);
  fresh.unmount();
  expect(live()).toHaveLength(0);
  render(<Intro state={intro(3000)} />);
  expect(roots()).toHaveLength(0);
  expect(screen.getByText("1.5x points")).toBeVisible();
});

const board = (): GameState => ({
  phase: "round_scoreboard",
  round: 1,
  multiplierPermille: 1000,
  serverNowMs: 0,
  deadlineMs: 8000,
  players: [
    {
      id: "a",
      name: "Ana",
      score: 150,
      roundDelta: 50,
      connected: true,
      left: false,
      finished: true,
    },
    {
      id: "b",
      name: "Ben",
      score: 400,
      roundDelta: 350,
      connected: true,
      left: false,
      finished: true,
    },
    {
      id: "c",
      name: "Cy",
      score: 100,
      roundDelta: 0,
      connected: true,
      left: false,
      finished: true,
    },
  ],
});
const counts = () =>
  Array.from(document.querySelectorAll("[data-count]")).map(
    (node) => node.textContent,
  );
const names = () =>
  screen.getAllByRole("listitem").map((row) => row.textContent);

it("counts scores up from score minus round delta and reorders into the new ranking", () => {
  reduceMotion(false);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(40);
  const { unmount } = render(
    <Scoreboard state={board()} title="Round scores" />,
  );
  // Rows are in the new order (Ben, Ana, Cy) even before motion runs.
  expect(names().map((text) => text?.split(/\d/)[0])).toEqual([
    "Ben",
    "Ana",
    "Cy",
  ]);
  expect(counts()).toEqual(["50", "100", "100"]);
  const [top] = roots();
  top.time(2.2);
  expect(
    counts()
      .map(Number)
      .every((value, i) => value >= [100, 100, 100][i]),
  ).toBe(true);
  // Before the reorder, Ben still sits where he ranked last round (below Ana and Cy).
  const rows = screen.getAllByRole("listitem");
  expect(gsap.getProperty(rows[0], "y")).toBe(80);
  expect(gsap.getProperty(rows[1], "y")).toBe(-40);
  top.progress(1);
  expect(counts()).toEqual(["400", "150", "100"]);
  expect(rows.map((row) => gsap.getProperty(row, "y"))).toEqual([0, 0, 0]);
  unmount();
  expect(live()).toHaveLength(0);
});

it("shows final scores immediately with no motion when reduced or mounted late", () => {
  reduceMotion(true);
  const reduced = render(<Scoreboard state={board()} title="Round scores" />);
  expect(counts()).toEqual(["400", "150", "100"]);
  expect(live()).toHaveLength(0);
  reduced.unmount();
  reduceMotion(false);
  render(
    <Scoreboard
      state={{ ...board(), deadlineMs: 3000 }}
      title="Round scores"
    />,
  );
  expect(counts()).toEqual(["400", "150", "100"]);
  expect(live()).toHaveLength(0);
});

const final = (scores: number[]): GameState => ({
  phase: "game_over",
  round: 3,
  multiplierPermille: 1000,
  serverNowMs: 0,
  players: scores.map((score, index) => ({
    id: `p${index}`,
    name: ["Ana", "Ben", "Cy", "Di"][index],
    score,
    connected: true,
    left: false,
    finished: true,
    roundDelta: 0,
  })),
});

it("ends on final totals with shared competition ranks", () => {
  vi.useFakeTimers();
  reduceMotion(false);
  render(<GameOver state={final([500, 500, 200, 100])} />);
  act(() => vi.advanceTimersByTime(7500));
  const rows = screen.getAllByRole("listitem");
  expect(rows.map((row) => row.textContent)).toEqual([
    "#1 Ana ★500 points",
    "#1 Ben ★500 points",
    "#3 Cy ★200 points",
    "#4 Di100 points",
  ]);
  expect(
    rows.map((row) =>
      row.querySelector("[data-rank]")?.getAttribute("data-rank"),
    ),
  ).toEqual(["1", "1", "3", "4"]);
});

it("resumes the podium ceremony after a reconnect without replaying past cues", () => {
  vi.useFakeTimers();
  reduceMotion(false);
  const state = final([300, 200, 100]);
  const first = render(<GameOver state={state} />);
  act(() => vi.advanceTimersByTime(3000));
  expect(sounds()).toEqual([zingerEffects.third, zingerEffects.second]);
  first.unmount();
  sound.mockClear();
  render(<GameOver state={state} />);
  // Third and second are already standing; only the drumroll is still ahead.
  expect(screen.getByText("Ben")).toBeVisible();
  expect(screen.getByText("Cy")).toBeVisible();
  expect(screen.queryByText("Ana")).toBeNull();
  expect(roots()).toHaveLength(0);
  act(() => vi.advanceTimersByTime(499));
  expect(sound).not.toHaveBeenCalled();
  act(() => vi.advanceTimersByTime(1));
  expect(sounds()).toEqual([zingerEffects.drumroll]);
});

// A page reload loses page memory; only the server's end time can place the ceremony.
const reload = (state: GameState) => {
  resetCeremony();
  return render(<GameOver state={state} />);
};
// Server clock far from the (fake) local clock: placement must not depend on skew.
const ENDED = 5_000_000_000;

it("resumes the podium after a page reload from the server's end time", () => {
  vi.useFakeTimers();
  reduceMotion(false);
  const ended = { ...final([300, 200, 100]), endedAtMs: ENDED };
  const first = render(<GameOver state={{ ...ended, serverNowMs: ENDED }} />);
  act(() => vi.advanceTimersByTime(3000));
  expect(sounds()).toEqual([zingerEffects.third, zingerEffects.second]);
  first.unmount();
  sound.mockClear();

  reload({ ...ended, serverNowMs: ENDED + 3000 });
  expect(screen.getByText("Ben")).toBeVisible();
  expect(screen.getByText("Cy")).toBeVisible();
  expect(screen.queryByText("Ana")).toBeNull();
  expect(roots()).toHaveLength(0);
  act(() => vi.advanceTimersByTime(499));
  expect(sound).not.toHaveBeenCalled();
  act(() => vi.advanceTimersByTime(1));
  expect(sounds()).toEqual([zingerEffects.drumroll]);
});

it("shows final scores without animation, confetti or sound when reloaded after the podium", () => {
  vi.useFakeTimers();
  reduceMotion(false);
  reload({
    ...final([300, 200, 100]),
    endedAtMs: ENDED,
    serverNowMs: ENDED + 60_000,
  });
  expect(screen.getByRole("heading", { name: "Final scores" })).toBeVisible();
  expect(screen.getAllByRole("listitem")).toHaveLength(3);
  expect(roots()).toHaveLength(0);
  act(() => vi.advanceTimersByTime(10_000));
  expect(sound).not.toHaveBeenCalled();
  expect(confetti.fire).not.toHaveBeenCalled();
});

it("plays a new game's podium in full after an earlier one finished", () => {
  vi.useFakeTimers();
  reduceMotion(false);
  const earlier = reload({
    ...final([300, 200, 100]),
    endedAtMs: ENDED,
    serverNowMs: ENDED + 60_000,
  });
  earlier.unmount();
  // Same players and scores, later game: its own end time starts the ceremony over.
  reload({
    ...final([300, 200, 100]),
    endedAtMs: ENDED + 600_000,
    serverNowMs: ENDED + 600_000,
  });
  expect(screen.getByRole("status")).toHaveTextContent("Here come");
  act(() => vi.advanceTimersByTime(7500));
  expect(sounds()).toEqual([
    zingerEffects.third,
    zingerEffects.second,
    zingerEffects.drumroll,
    zingerEffects.first,
  ]);
  expect(screen.getByRole("heading", { name: "Final scores" })).toBeVisible();
});

it("slams the winner in with confetti, and none when reduced", () => {
  vi.useFakeTimers();
  reduceMotion(false);
  const { unmount } = render(<GameOver state={final([300, 200, 100])} />);
  act(() => vi.advanceTimersByTime(3500));
  expect(screen.getByRole("status")).toHaveTextContent("And your winner is");
  expect(roots().length).toBeGreaterThan(0); // the rumble
  act(() => vi.advanceTimersByTime(1500));
  expect(screen.getByText("Ana")).toBeVisible();
  for (const timeline of roots()) timeline.progress(1);
  expect(confetti.fire).toHaveBeenCalledTimes(3);
  expect(confetti.fire.mock.calls[0][0]).toMatchObject({ shapes: ["square"] });
  unmount();
  expect(live()).toHaveLength(0);
  expect(confetti.fire.reset).toHaveBeenCalled();

  confetti.fire.mockClear();
  resetCeremony();
  reduceMotion(true);
  render(<GameOver state={final([300, 200, 100])} />);
  act(() => vi.advanceTimersByTime(5000));
  expect(screen.getByText("Ana")).toBeVisible();
  expect(live()).toHaveLength(0);
  expect(confetti.fire).not.toHaveBeenCalled();
});

const voting: GameState = {
  phase: "matchup_voting",
  round: 1,
  multiplierPermille: 1000,
  serverNowMs: 1000,
  votingOpensAtMs: 5000,
  deadlineMs: 25000,
  players: [],
  matchupId: "m",
  canVote: true,
  prompt: { id: "q", text: "The big question", submitted: false },
  answers: [
    { id: "a", text: "Left answer" },
    { id: "b", text: "Right answer" },
  ],
};

it("drops the prompt and slams answers in, never blocking the vote, and cleans up", () => {
  vi.useFakeTimers();
  reduceMotion(false);
  const send = vi.fn();
  const { unmount } = render(
    <ZingerGame state={voting} youId="v" ownerId="o" onSend={send} />,
  );
  expect(roots().length).toBeGreaterThan(0); // prompt drop
  act(() => vi.advanceTimersByTime(4000));
  // Both answers are mid-slam, yet the vote goes through the moment voting opens.
  expect(roots().length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole("button", { name: "Left answer" }));
  expect(send).toHaveBeenCalledWith({
    type: "update_vote",
    payload: { matchupId: "m", answerId: "a" },
  });
  unmount();
  expect(live()).toHaveLength(0);
});

it("shows the voting scene in the same order without motion when reduced", () => {
  vi.useFakeTimers();
  reduceMotion(true);
  render(<ZingerGame state={voting} youId="v" ownerId="o" onSend={() => {}} />);
  expect(
    screen.getByRole("heading", { name: "The big question" }),
  ).toBeVisible();
  expect(screen.queryByRole("button", { name: "Left answer" })).toBeNull();
  act(() => vi.advanceTimersByTime(3000));
  expect(screen.getByRole("button", { name: "Left answer" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Right answer" })).toBeNull();
  act(() => vi.advanceTimersByTime(500));
  expect(screen.getByRole("button", { name: "Right answer" })).toBeVisible();
  expect(live()).toHaveLength(0);
  expect(
    document.querySelector("[data-answer]")?.getAttribute("style"),
  ).toBeNull();
});

const waitingState = (unfinished: number): GameState => ({
  ...voting,
  votingOpensAtMs: 1000,
  players: [0, 1, 2].map((i) => ({
    id: `w${i}`,
    name: `P${i}`,
    connected: true,
    left: false,
    finished: i >= unfinished,
    score: 0,
    roundDelta: 0,
  })),
});

it("grows the waiting line in without moving content, and bumps it as the count changes", () => {
  reduceMotion(false);
  const view = (state: GameState) => (
    <ZingerGame state={state} youId="v" ownerId="o" onSend={() => {}} />
  );
  const { rerender, unmount } = render(view(waitingState(0)));
  // The slot exists while nobody is awaited, so the line arriving shifts nothing.
  const slot = document.querySelector("[aria-live=polite]:not(header *)");
  expect(slot).toBeEmptyDOMElement();
  expect(slot).toHaveClass("min-h-5");
  for (const timeline of roots()) timeline.progress(1);
  const before = live().length;
  rerender(view(waitingState(2)));
  const line = screen.getByText("Waiting on 2 players");
  expect(slot).toContainElement(line);
  expect(live().length).toBeGreaterThan(before);
  for (const timeline of roots()) timeline.progress(1);
  rerender(view(waitingState(1)));
  expect(screen.getByText("Waiting on 1 player")).toBe(line);
  expect(gsap.getTweensOf(line).length).toBeGreaterThan(0); // bump, not a re-mount
  unmount();
  expect(live()).toHaveLength(0);
});

it("shows the waiting line plainly when motion is reduced", () => {
  reduceMotion(true);
  render(
    <ZingerGame
      state={waitingState(2)}
      youId="v"
      ownerId="o"
      onSend={() => {}}
    />,
  );
  expect(screen.getByText("Waiting on 2 players")).toBeVisible();
  expect(live()).toHaveLength(0);
});

const finalVoting = (finished: boolean[]): GameState => ({
  ...waitingState(0),
  phase: "final_voting",
  round: 3,
  maxPicks: 3,
  votingOpensAtMs: undefined,
  deadlineMs: 31000,
  answers: [
    { id: "a", text: "First" },
    { id: "b", text: "Second" },
  ],
  players: finished.map((done, i) => ({
    id: `f${i}`,
    name: `P${i}`,
    connected: true,
    left: false,
    finished: done,
    score: 0,
    roundDelta: 0,
  })),
});

it("replaces the clock with an all-votes-in message once everyone has locked in", () => {
  reduceMotion(false);
  const view = (state: GameState) => (
    <ZingerGame state={state} youId="v" ownerId="o" onSend={() => {}} />
  );
  const { rerender } = render(view(finalVoting([true, false, false])));
  expect(screen.getByLabelText(/seconds remaining/)).toBeInTheDocument();
  expect(screen.getByText("Waiting on 2 players")).toBeInTheDocument();
  rerender(view(finalVoting([true, true, true])));
  expect(screen.queryByLabelText(/seconds remaining/)).toBeNull();
  expect(screen.getByText(/All votes are in/)).toBeInTheDocument();
  expect(screen.queryByText(/Waiting on/)).toBeNull();
});

it("still triggers every Zinger sound effect across a game", () => {
  vi.useFakeTimers();
  reduceMotion(false);
  const send = vi.fn();
  const fresh = () => ({ ...voting, serverNowMs: 1000 });
  const seen = () => new Set(sounds());
  // Round start.
  const intro1 = render(
    <ZingerGame
      state={{ ...fresh(), phase: "round_intro", deadlineMs: 25000 }}
      youId="v"
      ownerId="o"
      onSend={send}
    />,
  );
  intro1.unmount();
  // Voting: answers revealed, then a selection.
  const vote = render(
    <ZingerGame state={fresh()} youId="v" ownerId="o" onSend={send} />,
  );
  act(() => vi.advanceTimersByTime(4000));
  fireEvent.click(screen.getByRole("button", { name: "Left answer" }));
  vote.unmount();
  // Reveal: votes then points.
  const rev = render(<RevealScene state={reveal([2, 1])} players={players} />);
  act(() => vi.advanceTimersByTime(2500));
  rev.unmount();
  // Podium: third, second, drumroll, first.
  render(<GameOver state={final([300, 200, 100])} />);
  act(() => vi.advanceTimersByTime(5000));
  expect(seen()).toEqual(new Set(Object.values(zingerEffects)));
});
