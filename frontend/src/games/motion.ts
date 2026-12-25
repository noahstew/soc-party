"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { GameState } from "@/lib/protocol";
import { playSoundEffect } from "@/lib/sound-effects";

gsap.registerPlugin(useGSAP);
export { gsap, useGSAP };

// Server phase lengths (sonk.Config). Phases expose a deadline, not a start time,
// so scenes derive how far into the phase they mounted from `deadline - now`.
export const INTRO_MS = 4000;
export const REVEAL_MS = 7000;
export const SCOREBOARD_MS = 8000;
export const FINAL_REVEAL_MS = 12000;

/** Offsets (px) of the solid shadow plate: at rest, and while an item is lifted. */
export const PLATE_REST = 5;
export const PLATE_LIFT = 14;

const REDUCED = "(prefers-reduced-motion: reduce)";
const media = () =>
  typeof window !== "undefined" && window.matchMedia
    ? window.matchMedia(REDUCED)
    : null;

/** True when the player asks for no spatial motion; stays in sync with the OS setting. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const query = media();
      query?.addEventListener?.("change", notify);
      return () => query?.removeEventListener?.("change", notify);
    },
    () => media()?.matches ?? false,
    () => false,
  );
}

/** Milliseconds into a timed phase when this snapshot arrived (0 when unknown). */
export function phaseElapsed(
  state: Pick<GameState, "deadlineMs" | "serverNowMs">,
  durationMs: number,
): number {
  if (!state.deadlineMs) return 0;
  const left = state.deadlineMs - state.serverNowMs;
  return Math.min(durationMs, Math.max(0, durationMs - left));
}

/**
 * A scene's cue clock. `elapsed` is how far into the scene we mounted; cues already
 * past are applied silently and cues ahead fire on their original schedule. Later
 * snapshots never restart it because everything is captured once at mount.
 */
export function useCueStage(
  cues: { at: number; sound?: string | null }[],
  elapsed: number,
): { stage: number; initial: number } {
  const [fixed] = useState(() => ({
    cues,
    elapsed,
    local: Date.now(),
    initial: cues.filter((cue) => cue.at <= elapsed).length,
  }));
  const [stage, setStage] = useState(fixed.initial);
  useEffect(() => {
    const timers = fixed.cues.flatMap((cue, index) => {
      const delay = cue.at - fixed.elapsed - (Date.now() - fixed.local);
      if (delay <= 0) return [];
      return [
        setTimeout(() => {
          setStage(index + 1);
          if (cue.sound) playSoundEffect(cue.sound);
        }, delay),
      ];
    });
    return () => timers.forEach(clearTimeout);
  }, [fixed]);
  return { stage, initial: fixed.initial };
}

/**
 * Milliseconds into the podium ceremony. The server's `endedAtMs` places it even after a
 * page reload; both times are server clock, so client skew does not matter. A server
 * that does not send it falls back to page memory, which survives only a remount
 * (reconnect) and restarts on reload.
 */
let ceremony: { key: string; at: number } | null = null;
export function ceremonyElapsed(
  state: Pick<GameState, "endedAtMs" | "serverNowMs">,
  key: string,
): number {
  if (typeof state.endedAtMs === "number")
    return Math.max(0, state.serverNowMs - state.endedAtMs);
  const now = Date.now();
  if (ceremony?.key !== key) ceremony = { key, at: now };
  return Math.max(0, now - ceremony.at);
}
export function resetCeremony() {
  ceremony = null;
}

export type Entrance = {
  /** Properties to fly in from, relative to the resting place. */
  from: gsap.TweenVars;
  /** Where the fall ends; defaults to the origin. */
  to?: gsap.TweenVars;
  drop?: number;
  origin?: string;
  /** Resting tilt in degrees (stickers and stamps keep a small one). */
  rest?: number;
  /** Keep the shadow plate after landing; otherwise it hides behind the item. */
  keepPlate?: boolean;
};

const plateOf = (el: Element) =>
  Array.from(el.children).find((child) => child.hasAttribute("data-plate")) as
    HTMLElement | undefined;

/** Hide an item until its entrance; hard cut, never a fade. */
export const hide = (...items: Element[]) =>
  items.length && gsap.set(items, { opacity: 0 });

/**
 * Cardboard slam: cut in, fall with the shadow lifted, land with a squash, rebound
 * once, then hold perfectly still. Only transform and opacity change.
 */
export function slam(
  tl: gsap.core.Timeline,
  el: Element,
  at: number,
  {
    from,
    to,
    drop = 0.22,
    origin = "50% 100%",
    rest = 0,
    keepPlate = true,
  }: Entrance,
) {
  const plate = plateOf(el);
  const land = at + drop;
  // Items entering later wait hidden; those entering now are visible at once, in
  // their start pose, so content never lags its cue by a frame.
  if (at > 0) gsap.set(el, { opacity: 0 });
  tl.set(el, { opacity: 1, transformOrigin: origin }, at);
  tl.fromTo(
    el,
    { x: 0, y: 0, xPercent: 0, scaleX: 1, scaleY: 1, rotation: 0, ...from },
    {
      x: 0,
      y: 0,
      xPercent: 0,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      ...to,
      duration: drop,
      ease: "power3.in",
    },
    at,
  );
  tl.to(
    el,
    { scaleX: 1.07, scaleY: 0.88, duration: 0.06, ease: "power2.out" },
    land,
  );
  tl.to(
    el,
    {
      scaleX: 1,
      scaleY: 1,
      rotation: rest,
      duration: 0.3,
      ease: "back.out(3.5)",
    },
    land + 0.06,
  );
  if (plate) {
    tl.set(plate, { opacity: 1, x: PLATE_LIFT, y: PLATE_LIFT }, at);
    tl.to(
      plate,
      { x: PLATE_REST, y: PLATE_REST, duration: drop, ease: "power3.in" },
      at,
    );
    tl.set(plate, { opacity: keepPlate ? 1 : 0 }, land + 0.36);
  }
  if (!to && !rest)
    tl.set(el, { clearProps: "transform,transformOrigin" }, land + 0.37);
  return land + 0.36;
}

/** Hard cut with no motion: the reduced-motion twin of `slam`. */
export function appear(tl: gsap.core.Timeline, el: Element, at: number) {
  tl.set(el, { opacity: 1 }, at);
}

/** A short horizontal shake that settles back to rest. */
export function jolt(
  tl: gsap.core.Timeline,
  el: Element,
  at: number,
  power = 5,
) {
  tl.to(
    el,
    {
      keyframes: [
        { x: -power, duration: 0.04 },
        { x: power * 0.8, duration: 0.04 },
        { x: -power * 0.4, duration: 0.04 },
        { x: 0, duration: 0.04 },
      ],
    },
    at,
  );
}
