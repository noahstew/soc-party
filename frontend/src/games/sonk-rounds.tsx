import { useRef, useState } from "react";
import type { GameState } from "@/lib/protocol";
import { Badge } from "@/components/ui/badge";
import {
  gsap,
  hide,
  INTRO_MS,
  jolt,
  phaseElapsed,
  SCOREBOARD_MS,
  slam,
  appear,
  useGSAP,
  useReducedMotion,
} from "./motion";
import { Slab } from "./slab";

const sel = (root: React.RefObject<HTMLElement | null>) =>
  gsap.utils.selector(root) as <T extends Element>(selector: string) => T[];

/** Round N / Final round stamps in with a jolt, then the multiplier badge drops. */
export function Intro({ state }: { state: GameState }) {
  const root = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  // Entrances that finished before we mounted (a reconnect) are not replayed.
  const [elapsed] = useState(() => phaseElapsed(state, INTRO_MS));
  const multiplier = state.multiplierPermille / 1000;
  useGSAP(
    () => {
      if (elapsed >= 1800) return;
      const q = sel(root);
      const [stamp] = q("[data-stamp]");
      const [badge] = q("[data-badge]");
      const tl = gsap.timeline();
      if (reduced) {
        hide(badge);
        appear(tl, badge, 0.9);
        return;
      }
      slam(tl, stamp, 0.1, {
        from: { scaleX: 2.6, scaleY: 2.6, rotation: -12 },
        drop: 0.18,
        origin: "50% 50%",
        rest: -2,
      });
      jolt(tl, stamp, 0.28, 7);
      slam(tl, badge, 0.95, {
        from: { scaleX: 0.2, scaleY: 0.2, rotation: 18, y: -50 },
        drop: 0.22,
        origin: "50% 50%",
        rest: 3,
      });
    },
    { scope: root },
  );
  return (
    <div ref={root} data-scene="intro" className="py-12 text-center">
      <Slab data-stamp="" className="inline-block max-w-full">
        <p className="rounded-base border-2 border-border bg-main px-4 py-3 text-4xl font-heading break-words text-main-foreground sm:px-6 sm:text-5xl">
          {state.round === 3 ? "Final round" : `Round ${state.round}`}
        </p>
      </Slab>
      <div className="mt-6">
        <Slab data-badge="" className="inline-block">
          <Badge variant="neutral" className="px-4 py-1.5 text-xl">
            {multiplier}x points
          </Badge>
        </Slab>
      </div>
    </div>
  );
}

type Row = GameState["players"][number];
const byScore = (score: (p: Row) => number) => (a: Row, b: Row) =>
  score(b) - score(a) || a.name.localeCompare(b.name);

/**
 * Scores count up from `score - roundDelta`, then rows reorder from the previous
 * ranking into the new one. The DOM is always in the final order with final values;
 * motion only starts rows at their old place, so assistive tech reads the result.
 */
export function Scoreboard({
  state,
  title,
}: {
  state: Pick<GameState, "players" | "deadlineMs" | "serverNowMs">;
  title: string;
}) {
  const root = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const [elapsed] = useState(() => phaseElapsed(state, SCOREBOARD_MS));
  const players = [...state.players].sort(byScore((p) => p.score));
  useGSAP(
    () => {
      if (reduced || elapsed >= 3500) return;
      const q = sel(root);
      const rows = q<HTMLElement>("[data-row]");
      if (rows.length === 0) return;
      const list = rows[0].parentElement as HTMLElement;
      const gap = parseFloat(getComputedStyle(list).rowGap) || 0;
      const previous = players
        .map((player, index) => ({ player, index }))
        .sort((a, b) =>
          byScore((p) => p.score - p.roundDelta)(a.player, b.player),
        );
      const heights = rows.map((row) => row.offsetHeight);
      const tops = (order: number[]) => {
        const top: number[] = [];
        let y = 0;
        for (const index of order) {
          top[index] = y;
          y += heights[index] + gap;
        }
        return top;
      };
      const before = tops(previous.map((entry) => entry.index));
      const after = tops(players.map((_, index) => index));
      const tl = gsap.timeline();
      rows.forEach((row, index) => {
        const dy = before[index] - after[index];
        const player = players[index];
        const count = row.querySelector<HTMLElement>("[data-count]");
        slam(tl, row, index * 0.07, {
          from: { y: dy - 70, rotation: index % 2 ? 2 : -2 },
          to: { y: dy },
          drop: 0.2,
          rest: 0,
        });
        if (count && player.roundDelta !== 0) {
          const tally = { value: player.score - player.roundDelta };
          count.textContent = String(tally.value);
          tl.to(
            tally,
            {
              value: player.score,
              duration: 1.2,
              ease: "power2.out",
              onUpdate: () => {
                count.textContent = String(Math.round(tally.value));
              },
              onComplete: () => {
                count.textContent = String(player.score);
              },
            },
            0.9,
          );
        }
        if (dy !== 0)
          tl.to(row, { y: 0, duration: 0.75, ease: "back.out(1.5)" }, 2.3);
      });
    },
    { scope: root },
  );
  return (
    <section ref={root} data-scene="scoreboard">
      <h2 className="text-2xl font-heading">{title}</h2>
      <ol className="mt-5 flex flex-col gap-3">
        {players.map((player) => (
          <Slab as="li" key={player.id} data-row="">
            <div className="flex items-center justify-between rounded-base border-2 border-border bg-secondary-background p-3">
              <span>
                {player.name}
                {player.left ? " (left)" : ""}
              </span>
              <span className="font-heading">
                <span data-count="" className="tabular-nums">
                  {player.score}
                </span>{" "}
                <small className="text-muted-foreground">
                  (+{player.roundDelta})
                </small>
              </span>
            </div>
          </Slab>
        ))}
      </ol>
    </section>
  );
}
