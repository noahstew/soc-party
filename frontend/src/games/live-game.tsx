import type { ComponentProps } from "react";
import {
  isForgeryState,
  isGameState,
  type ForgeryState,
  type GameState,
} from "@/lib/protocol";
import type { AudioTrack } from "@/lib/use-audio";
import { forgeryAudio, forgeryTitle } from "./forgery-meta";
import { ForgeryGame } from "./forgery-game";
import { sonkAudio } from "./sonk-audio";
import { SonkGame } from "./sonk-game";
import { sonkTitle } from "./sonk-title";

// The room UI plays any game through this file. A new game adds its branch here.
export type LiveGameState = GameState | ForgeryState;

export const isLiveGame = (value: unknown): value is LiveGameState =>
  isForgeryState(value) || isGameState(value);

export const liveGameTitle = (state: LiveGameState): string =>
  "game" in state ? forgeryTitle(state) : sonkTitle(state);

export const liveGameAudio = (state: LiveGameState): AudioTrack | null =>
  "game" in state ? forgeryAudio(state) : sonkAudio(state);

export function LiveGame({
  state,
  ...props
}: Omit<ComponentProps<typeof SonkGame>, "state"> & { state: LiveGameState }) {
  return "game" in state ? (
    <ForgeryGame state={state} {...props} />
  ) : (
    <SonkGame state={state} {...props} />
  );
}
