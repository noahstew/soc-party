"use client";

import confetti from "canvas-confetti";
import { useCallback, useEffect, useRef } from "react";
import { useReducedMotion } from "./motion";

const TOKENS = ["--main", "--secondary", "--border", "--ring"];

/**
 * Square confetti on a viewport canvas owned by the scene. Nothing fires under
 * reduced motion, and leaving the scene clears every particle and frame.
 */
export function useConfetti() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const instance = useRef<confetti.CreateTypes | null>(null);
  const reduced = useReducedMotion();
  useEffect(
    () => () => {
      instance.current?.reset();
      instance.current = null;
    },
    [],
  );
  const fire = useCallback(
    (kind: "sweep" | "winner") => {
      if (reduced || !canvas.current) return;
      instance.current ??= confetti.create(canvas.current, {
        resize: true,
        useWorker: false,
        disableForReducedMotion: true,
      });
      const style = getComputedStyle(document.documentElement);
      const colors = TOKENS.map((token) =>
        style.getPropertyValue(token).trim(),
      ).filter(Boolean);
      const base = {
        shapes: ["square" as const],
        colors,
        flat: true,
        scalar: 1.1,
        gravity: 1.1,
        ticks: 140,
      };
      if (kind === "sweep") {
        instance.current({
          ...base,
          particleCount: 45,
          spread: 75,
          startVelocity: 38,
          origin: { x: 0.5, y: 0.65 },
        });
        return;
      }
      for (const x of [0.15, 0.85])
        instance.current({
          ...base,
          particleCount: 60,
          spread: 70,
          startVelocity: 52,
          angle: x < 0.5 ? 65 : 115,
          origin: { x, y: 0.95 },
        });
      instance.current({
        ...base,
        particleCount: 70,
        spread: 100,
        startVelocity: 40,
        origin: { x: 0.5, y: 0.5 },
      });
    },
    [reduced],
  );
  const element = (
    <canvas
      ref={canvas}
      aria-hidden="true"
      data-confetti=""
      className="pointer-events-none fixed inset-0 z-40 size-full"
    />
  );
  return { fire, element };
}
