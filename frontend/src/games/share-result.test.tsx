import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { GameState } from "@/lib/protocol";
import { ToastContext } from "@/lib/use-toast";
import { ShareResult } from "./share-result";
import { GameOver } from "./sonk-podium";

const draw = vi.hoisted(() => vi.fn());
vi.mock("./result-card", () => ({ resultCard: draw }));

const answer = {
  prompt: "A bad airline name",
  text: "Oops Air",
  author: "Sam",
};
const file = new File(["png"], "sonk-top-answer.png", { type: "image/png" });
const notify = vi.fn();
const share = vi.fn();
const canShare = vi.fn();
let downloads: string[];

function device(coarse: boolean) {
  vi.stubGlobal("matchMedia", () => ({ matches: coarse }));
}
function show(ui: React.ReactNode) {
  return render(
    <ToastContext value={{ notify, dismiss: vi.fn() }}>{ui}</ToastContext>,
  );
}
const tap = () =>
  fireEvent.click(screen.getByRole("button", { name: "Share the top answer" }));

beforeEach(() => {
  downloads = [];
  draw.mockReset().mockResolvedValue(file);
  notify.mockReset();
  share.mockReset().mockResolvedValue(undefined);
  canShare.mockReset().mockReturnValue(true);
  Object.assign(navigator, { share, canShare });
  URL.createObjectURL = vi.fn(() => "blob:card");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    downloads.push(this.download);
  });
  device(true);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "share");
  Reflect.deleteProperty(navigator, "canShare");
});

it("opens the share sheet with the image on a phone", async () => {
  show(<ShareResult answer={answer} />);
  tap();
  await waitFor(() => expect(share).toHaveBeenCalledWith({ files: [file] }));
  expect(draw).toHaveBeenCalledExactlyOnceWith(answer);
  expect(downloads).toEqual([]);
});

it.each([
  ["a desktop", () => device(false)],
  ["a phone that cannot share files", () => canShare.mockReturnValue(false)],
  [
    "a share sheet that fails",
    () => share.mockRejectedValue(new DOMException("no", "NotAllowedError")),
  ],
])("downloads the image on %s", async (_, setup) => {
  setup();
  show(<ShareResult answer={answer} />);
  tap();
  await waitFor(() => expect(downloads).toEqual(["sonk-top-answer.png"]));
  expect(notify).toHaveBeenCalledWith(expect.any(String), "success");
});

it("does nothing more when the player closes the share sheet", async () => {
  share.mockRejectedValue(new DOMException("closed", "AbortError"));
  show(<ShareResult answer={answer} />);
  tap();
  await waitFor(() => expect(share).toHaveBeenCalled());
  // A new task runs only after every pending promise callback, however many there are.
  await new Promise((resolve) => setTimeout(resolve));
  expect(downloads).toEqual([]);
  expect(notify).not.toHaveBeenCalled();
});

it("reports a failed image and draws it again on the next tap", async () => {
  draw.mockRejectedValueOnce(new Error("no canvas"));
  show(<ShareResult answer={answer} />);
  tap();
  await waitFor(() =>
    expect(notify).toHaveBeenCalledWith(expect.any(String), "error"),
  );
  tap();
  await waitFor(() => expect(share).toHaveBeenCalled());
});

it("offers the card on final scores only when there is a top answer", () => {
  const state: GameState = {
    phase: "game_over",
    round: 3,
    multiplierPermille: 2000,
    serverNowMs: 20_000,
    endedAtMs: 1_000,
    players: [],
  };
  const { unmount } = show(<GameOver state={state} />);
  expect(screen.getByRole("heading", { name: "Final scores" })).toBeVisible();
  expect(screen.queryByRole("button")).toBeNull();
  unmount();
  show(<GameOver state={{ ...state, topAnswer: answer }} />);
  expect(
    screen.getByRole("button", { name: "Share the top answer" }),
  ).toBeVisible();
});
