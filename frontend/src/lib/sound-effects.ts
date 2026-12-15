export const sonkEffects = {
  roundStart: "/audio/sound-effects/sonk/round-start.mp3",
  select: "/audio/sound-effects/sonk/select.mp3",
  addPoints: "/audio/sound-effects/sonk/add-points.mp3",
  drumroll: "/audio/sound-effects/sonk/drumroll.mp3",
  first: "/audio/sound-effects/sonk/first.mp3",
  second: "/audio/sound-effects/sonk/second.mp3",
  third: "/audio/sound-effects/sonk/third.mp3",
  revealAnswer: "/audio/sound-effects/sonk/reveal-answer.mp3",
  revealVotes: "/audio/sound-effects/sonk/reveal-votes.mp3",
} as const;

export const SOUND_EFFECT_EVENT = "sonkparty:sound-effect";
export function playSoundEffect(url: string) {
  window.dispatchEvent(new CustomEvent(SOUND_EFFECT_EVENT, { detail: url }));
}
