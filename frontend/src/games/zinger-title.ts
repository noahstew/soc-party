import type { GamePhase, GameState } from "@/lib/protocol";

const labels: Record<GamePhase, string> = {
  round_intro: "Get ready",
  answering: "Write your answers",
  matchup_voting: "Vote",
  matchup_reveal: "Results",
  round_scoreboard: "Scores",
  final_intro: "Get ready",
  final_answering: "Write your answer",
  final_voting: "Vote",
  final_reveal: "Results",
  game_over: "Final scores",
};

/** Tab title for the current phase, action first so it survives narrow tabs. */
export function zingerTitle({ phase, round }: GameState): string {
  if (phase === "game_over") return `${labels[phase]} · Zinger`;
  const stage = phase.startsWith("final_") ? "Final round" : `Round ${round}`;
  return `${labels[phase]} · ${stage} · Zinger`;
}
