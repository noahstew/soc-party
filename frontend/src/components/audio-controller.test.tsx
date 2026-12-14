import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { playSoundEffect, zingerEffects } from "@/lib/sound-effects";
import { AudioController } from "./audio-controller";
import { zingerAudio } from "@/games/zinger-audio";
import type { GameState } from "@/lib/protocol";

let audio: FakeAudio;
function fakeSource() {
  return {
    buffer: null as AudioBuffer | null,
    loop: false,
    connect: vi.fn(),
    disconnect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  };
}
class FakeAudio {
  state = "suspended";
  destination = {};
  volume = { connect: vi.fn(), disconnect: vi.fn(), gain: { value: 1 } };
  effects = { connect: vi.fn(), disconnect: vi.fn(), gain: { value: 1 } };
  gains = 0;
  sources: ReturnType<typeof fakeSource>[] = [];
  decodeAudioData = vi.fn().mockResolvedValue({ duration: 30 });
  createGain = () => (this.gains++ === 0 ? this.volume : this.effects);
  createBufferSource = () => {
    const source = fakeSource();
    this.sources.push(source);
    return source;
  };
  resume = vi.fn(async () => {
    this.state = "running";
  });
  close = vi.fn().mockResolvedValue(undefined);
}
const waiting = { url: "/audio/songs/waiting.mp3", loop: true, key: "lobby" };
const state: GameState = {
  phase: "answering",
  round: 1,
  multiplierPermille: 1000,
  serverNowMs: 1000,
  players: [],
};

// fireEvent.click does not move focus. Browsers do it on press: to the nearest
// element that takes mouse focus, or to nothing. Safari skips buttons and sliders.
function press(target: Element, focusable = "button, input, [tabindex]") {
  fireEvent.pointerDown(target);
  fireEvent.mouseDown(target);
  const next = target.closest<HTMLElement>(focusable);
  act(() => {
    if (next) next.focus();
    else (document.activeElement as HTMLElement | null)?.blur();
  });
  fireEvent.pointerUp(target);
  fireEvent.mouseUp(target);
  fireEvent.click(target);
}

beforeEach(() => {
  localStorage.clear();
  audio = new FakeAudio();
  vi.stubGlobal("AudioContext", function () {
    return audio;
  });
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(8),
    }),
  );
});

describe("audio controller", () => {
  it("plays cached one-shot effects with independent saved volume and mute", async () => {
    const view = render(<AudioController track={waiting} />);
    await waitFor(() => expect(audio.sources).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: "Audio settings" }));
    fireEvent.change(screen.getByRole("slider", { name: "Sound effects" }), {
      target: { value: "25" },
    });
    expect(audio.effects.gain.value).toBe(0.25);
    expect(audio.volume.gain.value).toBe(1);
    expect(localStorage.getItem("sonk-party.effects-volume")).toBe("0.25");
    act(() => playSoundEffect(zingerEffects.select));
    await waitFor(() => expect(audio.sources).toHaveLength(2));
    expect(audio.sources[1].loop).toBe(false);
    act(() => playSoundEffect(zingerEffects.select));
    await waitFor(() => expect(audio.sources).toHaveLength(3));
    expect(fetch).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole("button", { name: "Mute sound effects" }));
    act(() => playSoundEffect(zingerEffects.select));
    expect(audio.effects.gain.value).toBe(0);
    expect(audio.sources).toHaveLength(3);
    view.unmount();
    expect(audio.sources[1].stop).toHaveBeenCalledOnce();
    render(<AudioController track={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Audio settings" }));
    expect(screen.getByRole("slider", { name: "Sound effects" })).toHaveValue(
      "25",
    );
  });
  it("opens gear controls, changes volume, toggles mute and closes with Escape", async () => {
    render(<AudioController track={waiting} />);
    await waitFor(() => expect(audio.sources).toHaveLength(1));
    expect(audio.sources[0].loop).toBe(true);
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
    const gear = screen.getByRole("button", { name: "Audio settings" });
    fireEvent.click(gear);
    expect(gear).toHaveAttribute("aria-expanded", "true");
    fireEvent.change(screen.getByRole("slider", { name: "Music" }), {
      target: { value: "35" },
    });
    expect(audio.volume.gain.value).toBe(0.35);
    fireEvent.click(screen.getByRole("button", { name: "Mute music" }));
    expect(audio.volume.gain.value).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Unmute music" }));
    expect(audio.volume.gain.value).toBe(0.35);
    fireEvent.keyDown(screen.getByRole("slider", { name: "Music" }), {
      key: "Escape",
    });
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
    expect(gear).toHaveFocus();
    expect(audio.sources[0].start).toHaveBeenCalledOnce();
  });

  it("switches phases, caches songs, plays voting once and retains mute", async () => {
    const { rerender, unmount } = render(<AudioController track={waiting} />);
    await waitFor(() => expect(audio.sources).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: "Audio settings" }));
    fireEvent.click(screen.getByRole("button", { name: "Mute music" }));
    rerender(<AudioController track={zingerAudio(state)} />);
    await waitFor(() => expect(audio.sources).toHaveLength(2));
    expect(audio.sources[0].stop).toHaveBeenCalledOnce();
    expect(audio.sources[1].loop).toBe(true);
    expect(fetch).toHaveBeenCalledWith(
      "/audio/songs/zinger/gameplay.mp3",
      expect.anything(),
    );
    const voting = {
      ...state,
      phase: "matchup_voting" as const,
      matchupId: "a",
    };
    rerender(<AudioController track={zingerAudio(voting)} />);
    await waitFor(() => expect(audio.sources).toHaveLength(3));
    expect(audio.sources[1].stop).toHaveBeenCalledOnce();
    expect(audio.sources[2].loop).toBe(false);
    expect(fetch).toHaveBeenCalledWith(
      "/audio/songs/zinger/voting.mp3",
      expect.anything(),
    );
    rerender(
      <AudioController
        track={zingerAudio({
          ...voting,
          serverNowMs: 2000,
          voteSubmitted: true,
        })}
      />,
    );
    expect(audio.sources).toHaveLength(3);
    expect(audio.sources[2].start).toHaveBeenCalledOnce();
    rerender(<AudioController track={null} />);
    expect(audio.sources[2].stop).toHaveBeenCalledOnce();
    rerender(
      <AudioController track={zingerAudio({ ...voting, matchupId: "b" })} />,
    );
    await waitFor(() => expect(audio.sources).toHaveLength(4));
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(audio.volume.gain.value).toBe(0);
    expect(screen.getByRole("button", { name: "Unmute music" })).toBeVisible();
    unmount();
    expect(audio.sources[3].stop).toHaveBeenCalledOnce();
    expect(audio.close).toHaveBeenCalledOnce();
    expect(audio.volume.disconnect).toHaveBeenCalledOnce();
    const calls = audio.resume.mock.calls.length;
    fireEvent.pointerDown(window);
    expect(audio.resume).toHaveBeenCalledTimes(calls);
  });

  it("maps final answering/voting and silences other game phases", () => {
    expect(
      zingerAudio({ ...state, phase: "final_answering", round: 3 }),
    ).toMatchObject({ loop: true, url: "/audio/songs/zinger/gameplay.mp3" });
    expect(
      zingerAudio({ ...state, phase: "final_voting", round: 3 }),
    ).toMatchObject({ loop: false, url: "/audio/songs/zinger/voting.mp3" });
    for (const phase of [
      "round_intro",
      "matchup_reveal",
      "final_intro",
      "final_reveal",
      "game_over",
    ] as const) {
      expect(zingerAudio({ ...state, phase })).toBeNull();
    }
  });

  it("plays leaderboards once per round scoreboard and stops on exit", async () => {
    const scoreboard = { ...state, phase: "round_scoreboard" as const };
    const { rerender, unmount } = render(
      <AudioController track={zingerAudio(scoreboard)} />,
    );
    await waitFor(() => expect(audio.sources).toHaveLength(1));
    expect(fetch).toHaveBeenCalledWith(
      "/audio/songs/zinger/leaderboards.mp3",
      expect.anything(),
    );
    expect(audio.sources[0].loop).toBe(false);
    rerender(
      <AudioController
        track={zingerAudio({ ...scoreboard, serverNowMs: 2000 })}
      />,
    );
    expect(audio.sources).toHaveLength(1);
    rerender(
      <AudioController
        track={zingerAudio({ ...state, phase: "round_intro" })}
      />,
    );
    expect(audio.sources[0].stop).toHaveBeenCalledOnce();
    rerender(
      <AudioController track={zingerAudio({ ...scoreboard, round: 2 })} />,
    );
    await waitFor(() => expect(audio.sources).toHaveLength(2));
    expect(audio.sources[1].loop).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(zingerAudio({ ...scoreboard, round: 3 })).toBeNull();
    unmount();
    expect(audio.sources[1].stop).toHaveBeenCalledOnce();
  });

  it("retries blocked autoplay on pointer and keyboard interaction", async () => {
    audio.resume.mockRejectedValueOnce(new Error("Autoplay blocked"));
    render(<AudioController track={waiting} />);
    await waitFor(() => expect(audio.sources).toHaveLength(1));
    fireEvent.pointerDown(window);
    await waitFor(() => expect(audio.state).toBe("running"));
    audio.state = "suspended";
    fireEvent.keyDown(window, { key: "Enter" });
    await waitFor(() => expect(audio.resume).toHaveBeenCalledTimes(3));
  });

  it("does not start a stale download after a phase change or unmount", async () => {
    let resolve!: (value: Response) => void;
    vi.mocked(fetch).mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const { rerender, unmount } = render(<AudioController track={waiting} />);
    rerender(<AudioController track={zingerAudio(state)} />);
    await waitFor(() => expect(audio.sources).toHaveLength(1));
    unmount();
    await act(async () => {
      resolve(new Response(new ArrayBuffer(8)));
    });
    expect(audio.sources).toHaveLength(1);
    expect(audio.sources[0].stop).toHaveBeenCalledOnce();
  });

  it("keeps failed audio from blocking settings or game transitions", async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new Error("Offline"));
    const { rerender } = render(<AudioController track={waiting} />);
    await act(async () => {});
    expect(audio.sources).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Audio settings" }));
    expect(screen.getByRole("slider", { name: "Music" })).toBeVisible();
    rerender(<AudioController track={zingerAudio(state)} />);
    await waitFor(() => expect(audio.sources).toHaveLength(1));
  });

  it.each([
    ["Chromium and Firefox", undefined],
    ["Safari", "[tabindex]:not(button, input)"],
  ])(
    "stays open for presses inside and closes outside with %s focus rules",
    (_, focusable) => {
      render(
        <>
          <AudioController track={null} />
          <p>Outside</p>
        </>,
      );
      const gear = screen.getByRole("button", { name: "Audio settings" });
      press(gear, focusable);
      const menu = screen.getByRole("group", { name: "Audio controls" });
      for (const target of [
        ...screen.getAllByRole("slider"),
        screen.getByText("Music"),
        screen.getByText("Sound effects"),
        ...menu.querySelectorAll("svg"),
        menu,
      ]) {
        press(target, focusable);
        expect(menu).toBeInTheDocument();
      }
      press(screen.getByText("Outside"), focusable);
      expect(menu).not.toBeInTheDocument();

      press(gear, focusable);
      expect(screen.getAllByRole("slider")).toHaveLength(2);
      press(gear, focusable);
      expect(screen.queryByRole("slider")).not.toBeInTheDocument();

      press(gear, focusable);
      fireEvent.keyDown(document.activeElement!, { key: "Escape" });
      expect(screen.queryByRole("slider")).not.toBeInTheDocument();
    },
  );

  it("closes on an outside touch that does not move focus", () => {
    render(<AudioController track={null} />);
    press(screen.getByRole("button", { name: "Audio settings" }));
    fireEvent.pointerDown(document.body, { pointerType: "touch" });
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
  });

  it("closes when focus tabs to the page or out of it", () => {
    render(
      <>
        <AudioController track={null} />
        <button>Next</button>
      </>,
    );
    const gear = screen.getByRole("button", { name: "Audio settings" });
    press(gear);
    act(() => screen.getAllByRole("slider")[1].focus());
    act(() => screen.getByRole("button", { name: "Next" }).focus());
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
    press(gear);
    act(() => gear.blur());
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
  });

  it("mutes music and sound effects separately and restores each volume", () => {
    localStorage.setItem("sonk-party.music-volume", "0.6");
    localStorage.setItem("sonk-party.effects-volume", "0.3");
    render(<AudioController track={null} />);
    const levels = () => [audio.volume.gain.value, audio.effects.gain.value];
    expect(levels()).toEqual([0.6, 0.3]);
    fireEvent.click(screen.getByRole("button", { name: "Audio settings" }));
    expect(
      screen.queryByRole("button", { name: /mute audio/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Mute music" }));
    expect(levels()).toEqual([0, 0.3]);
    fireEvent.click(screen.getByRole("button", { name: "Mute sound effects" }));
    expect(levels()).toEqual([0, 0]);
    fireEvent.click(screen.getByRole("button", { name: "Unmute music" }));
    expect(levels()).toEqual([0.6, 0]);
    fireEvent.click(
      screen.getByRole("button", { name: "Unmute sound effects" }),
    );
    expect(levels()).toEqual([0.6, 0.3]);
  });

  it("remembers the music volume on the next visit", () => {
    const { unmount } = render(<AudioController track={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Audio settings" }));
    fireEvent.change(screen.getByRole("slider", { name: "Music" }), {
      target: { value: "40" },
    });
    expect(localStorage.getItem("sonk-party.music-volume")).toBe("0.4");
    expect(localStorage.getItem("sonk-party.effects-volume")).toBeNull();
    unmount();

    audio = new FakeAudio();
    render(<AudioController track={null} />);
    expect(audio.volume.gain.value).toBe(0.4);
    fireEvent.click(screen.getByRole("button", { name: "Audio settings" }));
    expect(screen.getByRole("slider", { name: "Music" })).toHaveValue("40");
    expect(screen.getByRole("slider", { name: "Sound effects" })).toHaveValue(
      "100",
    );
  });

  it.each([
    ["loud", 1],
    ["7", 1],
    ["-1", 0],
  ])("handles a saved music volume of %s", (saved, expected) => {
    localStorage.setItem("sonk-party.music-volume", saved);
    render(<AudioController track={null} />);
    expect(audio.volume.gain.value).toBe(expected);
  });

  it("still changes volume when storage is unavailable", () => {
    const blocked = () => {
      throw new Error("Storage blocked");
    };
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });
    try {
      render(<AudioController track={null} />);
      fireEvent.click(screen.getByRole("button", { name: "Audio settings" }));
      fireEvent.change(screen.getByRole("slider", { name: "Music" }), {
        target: { value: "40" },
      });
      expect(audio.volume.gain.value).toBe(0.4);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
