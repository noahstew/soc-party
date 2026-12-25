import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  isForgeryState,
  isGameState,
  type ForgeryState,
  type GamePlayer,
} from "@/lib/protocol";
import { ForgeryGame } from "./forgery-game";
import { isLiveGame, liveGameAudio, liveGameTitle } from "./live-game";

const NOW = 1_000_000;
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

const player = (
  id: string,
  name: string,
  more: Partial<GamePlayer> = {},
): GamePlayer => ({
  id,
  name,
  connected: true,
  left: false,
  score: 0,
  roundDelta: 0,
  finished: false,
  ...more,
});

const base: ForgeryState = {
  game: "forgery",
  phase: "answering",
  round: 2,
  rounds: 3,
  targetId: "sam",
  serverNowMs: NOW,
  deadlineMs: NOW + 60_000,
  players: [player("sam", "Sam"), player("bea", "Bea"), player("kai", "Kai")],
  prompt: {
    id: "q",
    text: "What would Sam get arrested for?",
    submitted: false,
  },
};
const voting: ForgeryState = {
  ...base,
  phase: "voting",
  matchupId: "r2",
  canVote: true,
  answers: [
    { id: "a1", text: "Tax fraud" },
    { id: "a2", text: "Arson", own: true },
    { id: "a3", text: "Jaywalking" },
  ],
};
const reveal: ForgeryState = {
  ...voting,
  phase: "reveal",
  canVote: false,
  voteSubmitted: true,
  selectedAnswerId: "a1",
  deadlineMs: NOW + 12_000,
  players: [
    player("sam", "Sam", { roundDelta: 100 }),
    player("bea", "Bea", { roundDelta: 300 }),
    player("kai", "Kai"),
  ],
  answers: [
    {
      id: "a1",
      text: "Tax fraud",
      real: true,
      votes: 1,
      authors: [{ id: "sam", name: "Sam", points: 100 }],
    },
    {
      id: "a2",
      text: "Arson",
      own: true,
      votes: 1,
      authors: [{ id: "bea", name: "Bea", points: 100 }],
    },
    {
      id: "a3",
      text: "Jaywalking",
      authors: [{ id: "kai", name: "Kai", points: 0 }],
    },
  ],
};

function play(state: ForgeryState, youId = "bea") {
  const onSend = vi.fn();
  const view = render(
    <ForgeryGame state={state} youId={youId} ownerId="sam" onSend={onSend} />,
  );
  return { onSend, ...view };
}

describe("Forgery answering", () => {
  it("asks the target for the truth and everyone else for a fake", () => {
    const { unmount } = play(base, "sam");
    expect(screen.getByText(/Tell the truth/)).toBeInTheDocument();
    unmount();
    const { onSend } = play(base);
    expect(screen.getByText(/Answer as Sam/)).toBeInTheDocument();
    fireEvent.change(
      screen.getByLabelText("What would Sam get arrested for?"),
      { target: { value: "Arson" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Submit answer" }));
    expect(onSend).toHaveBeenLastCalledWith({
      type: "submit_answer",
      payload: { promptId: "q", text: "Arson" },
    });
  });

  it("waits once the answer is locked", () => {
    play({ ...base, prompt: { ...base.prompt!, submitted: true } });
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Answer locked in");
  });
});

describe("Forgery voting", () => {
  it("sends a selection, then the vote, and never offers your own answer", () => {
    const { onSend } = play(voting);
    expect(screen.getByRole("button", { name: /Arson/ })).toBeDisabled();
    expect(
      screen.queryByRole("button", { name: "Submit vote" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tax fraud" }));
    const payload = { matchupId: "r2", answerId: "a1" };
    expect(onSend).toHaveBeenLastCalledWith({ type: "update_vote", payload });
    fireEvent.click(screen.getByRole("button", { name: "Submit vote" }));
    expect(onSend).toHaveBeenLastCalledWith({ type: "cast_vote", payload });
  });

  it("restores a selection after a reconnect", () => {
    play({ ...voting, selectedAnswerId: "a3" });
    expect(screen.getByRole("button", { name: "Jaywalking" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.getByRole("button", { name: "Submit vote" }),
    ).toBeInTheDocument();
  });

  it("locks every answer after voting, and always for the target", () => {
    const { unmount } = play({
      ...voting,
      voteSubmitted: true,
      selectedAnswerId: "a1",
    });
    expect(screen.getByText("Vote locked in")).toBeInTheDocument();
    for (const button of screen.getAllByRole("button"))
      expect(button).toBeDisabled();
    unmount();
    play({ ...voting, canVote: false }, "sam");
    expect(screen.getByText(/Keep a straight face/)).toBeInTheDocument();
    for (const button of screen.getAllByRole("button"))
      expect(button).toBeDisabled();
  });
});

describe("Forgery reveal", () => {
  const cards = () =>
    screen
      .getAllByRole("listitem")
      .filter((item) => item.parentElement?.closest("li") === null);

  it("names the forgers first and the real answer last", () => {
    const { container } = play(reveal);
    act(() => void vi.advanceTimersByTime(600));
    expect(within(cards()[0]).getByText("1 vote")).toBeInTheDocument();
    expect(within(cards()[2]).getByText("0 votes")).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(1500));
    expect(within(cards()[1]).getByText("Bea")).toBeInTheDocument();
    expect(within(cards()[0]).queryByText("Sam")).not.toBeInTheDocument();
    expect(container.querySelector("[data-real]")).toBeNull();
    act(() => void vi.advanceTimersByTime(2000));
    expect(container.querySelector("[data-real]")).toBe(cards()[0]);
    expect(cards()[0]).toHaveTextContent("Real answer");
    expect(cards()[0]).toHaveTextContent("Sam+100");
    expect(
      screen.getByText("You spotted the real answer!"),
    ).toBeInTheDocument();
    expect(screen.getByText("You earned +300 this round.")).toBeInTheDocument();
  });

  it("goes straight to the result when mounted late", () => {
    play({ ...reveal, deadlineMs: NOW + 3_000 });
    expect(
      screen.getByText("You spotted the real answer!"),
    ).toBeInTheDocument();
  });

  it.each<[string, string, Partial<ForgeryState>, RegExp]>([
    ["the target", "sam", {}, /1 player spotted your answer/],
    ["a fooled voter", "kai", { selectedAnswerId: "a2" }, /Fooled by Bea!/],
    ["a non-voter", "kai", { selectedAnswerId: undefined }, /didn’t vote/],
    [
      "a player who wrote the truth",
      "bea",
      {
        selectedAnswerId: "a3",
        answers: [{ ...reveal.answers![0], own: true }, reveal.answers![2]],
      },
      /You wrote the real answer!/,
    ],
    [
      "a voter with nothing to vote on",
      "kai",
      { selectedAnswerId: undefined, answers: [reveal.answers![0]] },
      /no fake to vote on/,
    ],
  ])("tells %s what happened", (_, youId, more, text) => {
    play({ ...reveal, deadlineMs: NOW + 3_000, ...more }, youId);
    expect(screen.getByText(text)).toBeInTheDocument();
  });
});

describe("Forgery between rounds", () => {
  it("introduces the target", () => {
    const intro: ForgeryState = {
      ...base,
      phase: "round_intro",
      prompt: undefined,
    };
    const { unmount } = play(intro);
    expect(screen.getByText("Round 2 of 3")).toBeInTheDocument();
    expect(screen.getByText("Sam")).toBeInTheDocument();
    unmount();
    play(intro, "sam");
    expect(screen.getByText("You!")).toBeInTheDocument();
  });

  it("explains a skipped round", () => {
    const skipped: ForgeryState = { ...base, phase: "round_skipped" };
    const { unmount } = play(skipped);
    expect(screen.getByText(/Sam didn’t answer in time/)).toBeInTheDocument();
    unmount();
    play({
      ...skipped,
      players: [
        player("sam", "Sam", { left: true, connected: false }),
        ...base.players.slice(1),
      ],
    });
    expect(screen.getByText(/Sam left the game/)).toBeInTheDocument();
  });

  it("lets only the owner return to the lobby", () => {
    const over: ForgeryState = {
      ...base,
      phase: "game_over",
      prompt: undefined,
      deadlineMs: undefined,
      endedAtMs: NOW - 60_000,
    };
    const { unmount } = play(over);
    expect(
      screen.getByRole("heading", { name: "Final scores" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    unmount();
    const { onSend } = play(over, "sam");
    fireEvent.click(screen.getByRole("button", { name: "Return to lobby" }));
    expect(onSend).toHaveBeenCalledWith({
      type: "return_to_lobby",
      payload: {},
    });
  });
});

describe("live game dispatch", () => {
  it("tells the two games apart", () => {
    for (const state of [base, voting, reveal]) {
      expect(isForgeryState(state)).toBe(true);
      expect(isGameState(state)).toBe(false);
      expect(isLiveGame(state)).toBe(true);
    }
    expect(liveGameTitle(voting)).toBe("Vote · Round 2 of 3 · Forgery");
    expect(liveGameAudio(voting)).toMatchObject({ key: "forgery:voting:2" });
    expect(liveGameAudio(reveal)).toBeNull();
  });

  it.each<[string, object]>([
    ["another game", { game: "other" }],
    ["an unknown phase", { phase: "final_voting" }],
    ["a missing prompt", { prompt: undefined }],
    ["a broken answer", { answers: [{ id: "a1" }] }],
    ["a broken player", { players: [{ id: "sam" }] }],
  ])("rejects %s", (_, change) => {
    expect(isLiveGame({ ...base, ...change })).toBe(false);
  });
});
