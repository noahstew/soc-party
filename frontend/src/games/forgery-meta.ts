import type { ForgeryPhase, ForgeryState } from "@/lib/protocol";
import type { AudioTrack } from "@/lib/use-audio";

const labels: Record<ForgeryPhase, string> = {
  round_intro: "Get ready",
  answering: "Write your answer",
  voting: "Vote",
  reveal: "Results",
  round_skipped: "Round skipped",
  round_scoreboard: "Scores",
  game_over: "Final scores",
};

/** Tab title for the current phase, action first so it survives narrow tabs. */
export function forgeryTitle({ phase, round, rounds }: ForgeryState): string {
  if (phase === "game_over") return `${labels[phase]} · Forgery`;
  return `${labels[phase]} · Round ${round} of ${rounds} · Forgery`;
}

const songs: Partial<Record<ForgeryPhase, { file: string; loop: boolean }>> = {
  answering: { file: "gameplay", loop: true },
  voting: { file: "voting", loop: false },
  round_scoreboard: { file: "leaderboards", loop: false },
};

/** Forgery borrows sonk's music until it has its own. */
export function forgeryAudio({
  phase,
  round,
}: ForgeryState): AudioTrack | null {
  const song = songs[phase];
  return song
    ? {
        url: `/audio/songs/sonk/${song.file}.mp3`,
        loop: song.loop,
        key: `forgery:${phase}:${round}`,
      }
    : null;
}
