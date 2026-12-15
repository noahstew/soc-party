import { act, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { GameState } from "@/lib/protocol";
import { ZingerGame } from "./zinger-game";

// jsdom has no layout, so these pin the structure that keeps phase changes from moving
// controls (#38). The pixel measurements are scripts/measure-cls.

afterEach(() => vi.useRealTimers());

const voting: GameState = {
  phase: "matchup_voting",
  round: 1,
  multiplierPermille: 1000,
  serverNowMs: 1000,
  votingOpensAtMs: 5000,
  deadlineMs: 25000,
  matchupId: "m1",
  canVote: false,
  players: [
    {
      id: "v",
      name: "Vic",
      connected: true,
      left: false,
      finished: false,
      score: 0,
      roundDelta: 0,
    },
  ],
  prompt: { id: "q", text: "The big question", submitted: false },
  answers: [
    { id: "a", text: "Left answer" },
    { id: "b", text: "Right answer" },
  ],
};

const view = (state: GameState, youId = "v") => (
  <ZingerGame state={state} youId={youId} ownerId="v" onSend={() => {}} />
);

it("hangs the game card from the top and keeps the waiting line at its bottom", () => {
  const { container } = render(view(voting));
  const frame = container.querySelector("[data-game-frame]");
  const card = container.querySelector("[data-game-card]");
  const slot = container.querySelector("[data-waiting-slot]");
  // The page centres its content; the game fills it instead, so a taller or shorter
  // scene cannot move the card.
  expect(frame?.parentElement).toHaveClass("flex-1");
  expect(frame).toHaveClass("flex-1");
  expect(card).toHaveClass("flex-1");
  expect(slot?.parentElement).toBe(card);
  expect(slot).toHaveClass("mt-auto", "min-h-5");
});

it("shows the head-to-head clock in the header when voting opens, never above the answers", () => {
  vi.useFakeTimers();
  const { container } = render(view(voting));
  const header = container.querySelector("header")!;
  const scene = container.querySelector('[data-scene="voting"]')!;
  expect(screen.getByLabelText(/seconds remaining/)).not.toBeVisible();
  act(() => vi.advanceTimersByTime(4000));
  const clock = screen.getByLabelText("20 seconds remaining");
  expect(clock).toBeVisible();
  expect(header).toContainElement(clock);
  expect(scene).not.toContainElement(clock);
});

it("reserves the action slot below the answers for the author's notice and the vote", () => {
  vi.useFakeTimers();
  const { container } = render(view(voting));
  const slot = container.querySelector("[data-action-slot]");
  // Reserved before anything arrives in it.
  expect(slot).toBeEmptyDOMElement();
  expect(slot).toHaveClass("min-h-11");
  act(() => vi.advanceTimersByTime(4000));
  const notice = screen.getByText(/The other players are voting/);
  expect(slot).toContainElement(notice);
  // Below both answers in document order, so it pushes nothing they hold.
  for (const name of ["Left answer", "Right answer"])
    expect(
      screen
        .getByRole("button", { name })
        .compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
});

it("keeps Submit vote and Vote locked in in the same slot", () => {
  const open = { ...voting, serverNowMs: 6000, canVote: true };
  const { container, rerender } = render(
    view({ ...open, selectedAnswerIds: ["a"] }),
  );
  const slot = container.querySelector("[data-action-slot]");
  expect(slot).toContainElement(
    screen.getByRole("button", { name: "Submit vote" }),
  );
  rerender(view({ ...open, selectedAnswerIds: ["a"], voteSubmitted: true }));
  expect(slot).toContainElement(screen.getByText("Vote locked in"));
});

it("pins Return to lobby to the bottom of the card on phones", () => {
  render(
    view({
      ...voting,
      phase: "game_over",
      round: 3,
      prompt: undefined,
      answers: undefined,
    }),
  );
  expect(screen.getByRole("button", { name: "Return to lobby" })).toHaveClass(
    "mt-auto",
  );
});

it("lands podium names in full-height columns and mounts the final scores fresh", () => {
  vi.useFakeTimers();
  render(
    view({
      ...voting,
      phase: "game_over",
      round: 3,
      // Its own scores, so no earlier ceremony in this file is resumed.
      players: [{ ...voting.players[0], score: 100 }],
      endedAtMs: undefined,
      prompt: undefined,
      answers: undefined,
    }),
  );
  const columns = document.querySelectorAll("[data-podium-column]");
  expect(columns).toHaveLength(3);
  // Stretched columns hold the step at the bottom, so a name arriving above it moves nothing.
  columns.forEach((column) =>
    expect(column).toHaveClass("flex", "flex-col", "justify-end"),
  );
  expect(document.querySelector("[data-podium]")).not.toHaveClass("items-end");
  const heading = screen.getByRole("heading", { name: "The podium" });
  act(() => vi.advanceTimersByTime(7500));
  expect(
    screen.getByRole("heading", { name: "Final scores" }),
  ).toBeInTheDocument();
  // A reused heading would be reported as a layout shift when it changed text and place.
  expect(heading.isConnected).toBe(false);
});
