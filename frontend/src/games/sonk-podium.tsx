import { useRef } from "react";
import type { GameState, Player } from "@/lib/protocol";
import { PlayerAvatar } from "@/components/player-avatar";
import { sonkEffects } from "@/lib/sound-effects";
import { useConfetti } from "./confetti";
import {
  ceremonyElapsed,
  gsap,
  slam,
  useCueStage,
  useGSAP,
  useReducedMotion,
} from "./motion";
import { ShareResult } from "./share-result";
import { Slab } from "./slab";

export function GameOver({
  state,
  players: roster = [],
}: {
  state: GameState;
  players?: Player[];
}) {
  const root = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const confetti = useConfetti();
  const players = [...state.players].sort(
    (a, b) => b.score - a.score || a.name.localeCompare(b.name),
  );
  const ranked = players.map((player) => ({
    ...player,
    rank:
      players.findIndex((candidate) => candidate.score === player.score) + 1,
  }));
  const avatar = (id: string, name: string, podium = false) => {
    const player = roster.find((candidate) => candidate.id === id);
    return player ? (
      <div
        className={
          podium
            ? "mx-auto mb-1 size-12 sm:mb-2 sm:size-22"
            : "size-8 shrink-0 sm:size-10"
        }
      >
        <PlayerAvatar avatarId={player.avatarId} name={name} />
      </div>
    ) : null;
  };
  // Capture the ceremony once; room snapshots must not replay it. A remount
  // (reconnect or reload) resumes from where the ceremony would be.
  const present = new Set(ranked.map((player) => player.rank));
  const { stage, initial } = useCueStage(
    [
      { at: 500, sound: present.has(3) ? sonkEffects.third : null },
      { at: 2000, sound: present.has(2) ? sonkEffects.second : null },
      { at: 3500, sound: present.has(1) ? sonkEffects.drumroll : null },
      { at: 5000, sound: present.has(1) ? sonkEffects.first : null },
      { at: 7500 },
    ],
    ceremonyElapsed(state, ranked.map((p) => `${p.id}:${p.score}`).join("|")),
  );

  useGSAP(
    () => {
      if (reduced || stage === 0 || stage <= initial) return;
      const q = gsap.utils.selector(root) as <T extends Element>(
        selector: string,
      ) => T[];
      const tl = gsap.timeline();
      const land = (rank: number, from: gsap.TweenVars, at = 0) => {
        const [step] = q(`[data-rank="${rank}"][data-step]`);
        q(`[data-name-block="${rank}"]`).forEach((block, index) => {
          slam(tl, block, at + index * 0.1, { from, drop: 0.3 });
        });
        // The step takes the hit.
        if (step)
          tl.fromTo(
            step,
            { scaleY: 1, transformOrigin: "50% 100%" },
            {
              scaleY: 0.93,
              duration: 0.07,
              yoyo: true,
              repeat: 1,
              ease: "power2.out",
              clearProps: "transform",
            },
            at + 0.3,
          );
      };
      if (stage === 1)
        land(3, { y: -300, rotation: -6, scaleX: 1.1, scaleY: 1.1 });
      if (stage === 2)
        land(2, { y: -340, rotation: 6, scaleX: 1.1, scaleY: 1.1 });
      if (stage === 3) {
        // Tension: the winner's step rumbles harder until the drumroll ends.
        const [step] = q('[data-rank="1"][data-step]');
        const [mark] = q("[data-mark]");
        if (step)
          tl.to(step, {
            x: "random(-2, 2)",
            y: "random(-1, 1)",
            duration: 0.05,
            repeat: 14,
            repeatRefresh: true,
          })
            .to(step, {
              x: "random(-5, 5)",
              rotation: "random(-1.2, 1.2)",
              duration: 0.04,
              repeat: 16,
              repeatRefresh: true,
            })
            .set(step, { x: 0, y: 0, rotation: 0 });
        if (mark)
          tl.to(
            mark,
            {
              scale: 1.35,
              duration: 0.18,
              repeat: 7,
              yoyo: true,
              ease: "power1.inOut",
            },
            0,
          );
      }
      if (stage === 4) {
        const [grid] = q("[data-podium]");
        land(1, { y: -460, rotation: -4, scaleX: 1.5, scaleY: 1.5 });
        if (grid)
          tl.to(
            grid,
            {
              keyframes: [
                { y: 9, duration: 0.05 },
                { y: -4, duration: 0.07 },
                { y: 0, duration: 0.07 },
              ],
            },
            0.32,
          );
        tl.call(() => confetti.fire("winner"), undefined, 0.32);
      }
      if (stage === 5) {
        q<HTMLElement>("[data-row]").forEach((row, index) => {
          slam(tl, row, index * 0.09, {
            from: { y: 60, rotation: index % 2 ? 2 : -2 },
            drop: 0.2,
          });
        });
        q("[data-final-title]").forEach((title) => {
          slam(tl, title, 0, { from: { y: -60 }, drop: 0.2 });
        });
      }
    },
    { scope: root, dependencies: [stage, reduced] },
  );

  return (
    <div ref={root} data-scene="podium">
      {confetti.element}
      {stage === 5 ? (
        // Keyed apart: a reused heading would be reported as moving when the scores arrive.
        <section key="scores">
          <h2
            data-final-title=""
            className="text-center text-2xl font-heading sm:text-3xl"
          >
            Final scores
          </h2>
          <ol className="mt-3 flex flex-col gap-2 sm:mt-6 sm:gap-3">
            {ranked.map((player) => (
              <Slab as="li" key={player.id} data-row="" data-rank={player.rank}>
                <div
                  data-rank={player.rank}
                  className="podium-medal flex flex-wrap items-center justify-between gap-2 rounded-base border-2 border-border bg-secondary-background p-2 sm:p-4"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {avatar(player.id, player.name)}
                    <span className="font-heading break-words">
                      #{player.rank} {player.name}
                      {player.rank <= 3 ? " ★" : ""}
                    </span>
                  </div>
                  <span>{player.score} points</span>
                </div>
              </Slab>
            ))}
          </ol>
          {state.topAnswer && <ShareResult answer={state.topAnswer} />}
        </section>
      ) : (
        <section
          key="podium"
          aria-label="Podium reveal"
          className="py-2 text-center sm:py-6"
        >
          <h2 className="text-2xl font-heading sm:text-3xl">The podium</h2>
          <p role="status" className="mt-2 min-h-7 font-heading sm:mt-3">
            {stage === 0
              ? "Here come your champions…"
              : stage === 3
                ? "And your winner is…"
                : stage === 4
                  ? "Your champions!"
                  : "Taking their place…"}
          </p>
          <div
            data-podium=""
            aria-live="polite"
            className="mt-3 grid min-h-60 grid-cols-3 gap-2 sm:mt-8 sm:min-h-80 sm:gap-4"
          >
            {[2, 1, 3].map((rank) => {
              const revealed = stage >= (rank === 3 ? 1 : rank === 2 ? 2 : 4);
              return (
                // Full-height columns with the step at the bottom: a name landing on top
                // grows into reserved space instead of moving the column.
                <div
                  key={rank}
                  data-podium-column=""
                  className="flex min-w-0 flex-col justify-end"
                >
                  {revealed &&
                    ranked
                      .filter((player) => player.rank === rank)
                      .map((player) => (
                        <div
                          key={player.id}
                          data-name-block={rank}
                          className="mb-3 break-words"
                        >
                          {avatar(player.id, player.name, true)}
                          <p className="text-lg font-heading sm:text-2xl">
                            {player.name}
                          </p>
                          <p className="text-sm">{player.score} points</p>
                        </div>
                      ))}
                  <div
                    data-rank={rank}
                    data-step=""
                    data-revealed={revealed}
                    className={`podium-step podium-medal flex items-start justify-center rounded-t-base border-2 border-border pt-2 text-2xl font-heading sm:pt-5 sm:text-4xl ${rank === 1 ? "h-28 sm:h-[180px]" : rank === 2 ? "h-20 sm:h-[130px]" : "h-14 sm:h-[90px]"}`}
                  >
                    <span
                      data-mark={rank === 1 && stage === 3 ? "" : undefined}
                      aria-label={`Place ${rank}`}
                    >
                      {rank === 1 && stage === 3 ? "?" : rank}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
