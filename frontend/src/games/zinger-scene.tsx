import { useEffect, useRef, useState } from "react";
import type { GameAnswer, GameState, Player } from "@/lib/protocol";
import { PlayerAvatar } from "@/components/player-avatar";
import { playSoundEffect, zingerEffects } from "@/lib/sound-effects";
import { useConfetti } from "./confetti";
import {
  gsap,
  jolt,
  PLATE_REST,
  phaseElapsed,
  REVEAL_MS,
  FINAL_REVEAL_MS,
  slam,
  useCueStage,
  useGSAP,
  useReducedMotion,
} from "./motion";
import { Slab } from "./slab";

const el = (root: React.RefObject<HTMLElement | null>) =>
  gsap.utils.selector(root) as <T extends Element>(selector: string) => T[];

// One clock per scene; snapshots do not restart its effects or choreography.
export function useVotingScene(state: GameState) {
  const [origin] = useState(() => ({
    server: state.serverNowMs,
    local: Date.now(),
    opens: state.votingOpensAtMs ?? state.serverNowMs,
  }));
  const remaining = () =>
    origin.opens - origin.server - (Date.now() - origin.local);
  const [initial] = useState(() =>
    remaining() > 1000 ? 0 : remaining() > 500 ? 1 : remaining() > 0 ? 2 : 3,
  );
  const [stage, setStage] = useState(initial);
  useEffect(() => {
    const timers = [1000, 500, 0].map((offset, index) => {
      const delay =
        origin.opens - origin.server - (Date.now() - origin.local) - offset;
      if (delay <= 0) return undefined;
      return setTimeout(() => {
        setStage(index + 1);
        if (index < 2) playSoundEffect(zingerEffects.revealAnswer);
      }, delay);
    });
    return () => timers.forEach(clearTimeout);
  }, [origin]);
  // The prompt only drops in when we saw the scene begin, not on a late reconnect.
  const [fresh] = useState(() => remaining() > 3600);
  return { stage, initial, fresh };
}

/**
 * True once head-to-head voting opens (the scene's stage 3), on the same clock as
 * `useVotingScene` but without its sounds. Remount it per matchup.
 */
export function useVotingOpen(state: GameState) {
  const [origin] = useState(() => ({
    server: state.serverNowMs,
    local: Date.now(),
    opens: state.votingOpensAtMs ?? state.serverNowMs,
  }));
  const remaining = () =>
    origin.opens - origin.server - (Date.now() - origin.local);
  const [open, setOpen] = useState(() => remaining() <= 0);
  useEffect(() => {
    const delay = origin.opens - origin.server - (Date.now() - origin.local);
    if (delay <= 0) return;
    const timer = setTimeout(() => setOpen(true), delay);
    return () => clearTimeout(timer);
  }, [origin]);
  return open;
}

/**
 * Prompt drops in, then each answer slams in from its own side. Entrances already
 * past at mount stay put; nothing here gates input, which the scene stages decide.
 */
export function useVotingMotion(
  root: React.RefObject<HTMLElement | null>,
  scene: { stage: number; initial: number; fresh: boolean },
) {
  const reduced = useReducedMotion();
  const { stage, initial, fresh } = scene;
  useGSAP(
    () => {
      if (reduced) return;
      const q = el(root);
      const prompt = q("[data-prompt]")[0];
      if (stage === 0) {
        if (!prompt || !fresh || stage !== initial) return;
        slam(gsap.timeline(), prompt, 0.1, {
          from: { y: -180, rotation: -5 },
          drop: 0.3,
        });
        return;
      }
      if (stage <= initial || stage > 2) return;
      const answer = q(`[data-answer="${stage - 1}"]`)[0];
      if (!answer) return;
      const side = stage === 1 ? -1 : 1;
      const tl = gsap.timeline();
      slam(tl, answer, 0, {
        from: { xPercent: side * 115, rotation: side * 7 },
        drop: 0.26,
        keepPlate: false,
      });
      // The prompt shrinks as the first answer arrives; bump it so the swap reads as motion.
      if (prompt && stage === 1)
        tl.fromTo(
          prompt,
          { scale: 1.06 },
          { scale: 1, duration: 0.3, ease: "back.out(3)" },
          0,
        );
    },
    { scope: root, dependencies: [stage, reduced] },
  );
}

type Outcome = "winner" | "loser" | "tie" | undefined;

export function RevealScene({
  state,
  players = [],
}: {
  state: GameState;
  players?: Player[];
}) {
  const root = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const confetti = useConfetti();
  const finalReveal = state.phase === "final_reveal";
  const { stage, initial } = useCueStage(
    [
      { at: 500, sound: zingerEffects.revealVotes },
      { at: 1500 },
      { at: 2500, sound: zingerEffects.addPoints },
    ],
    phaseElapsed(state, finalReveal ? FINAL_REVEAL_MS : REVEAL_MS),
  );
  const answers = state.answers ?? [];
  // Head-to-head only: the higher vote total wins and the other sags. Ties have neither.
  const [a, b] = answers;
  const decided =
    !finalReveal && answers.length === 2 && (a.votes ?? 0) !== (b.votes ?? 0);
  const outcomeOf = (answer: GameAnswer): Outcome => {
    if (finalReveal || answers.length !== 2) return undefined;
    if (!decided) return "tie";
    const top = Math.max(a.votes ?? 0, b.votes ?? 0);
    return (answer.votes ?? 0) === top ? "winner" : "loser";
  };

  useGSAP(
    () => {
      if (reduced || stage === 0) return;
      const q = el(root);
      const tl = gsap.timeline();
      const animate = stage > initial;
      q<HTMLElement>("[data-card]").forEach((card) => {
        const within = (selector: string) =>
          Array.from(card.querySelectorAll<HTMLElement>(selector));
        if (stage === 1 && animate) {
          within("[data-sticker]").forEach((sticker) => {
            // Slapped on from the camera, off-kilter like a real sticker.
            slam(tl, sticker, 0, {
              from: { scaleX: 2.6, scaleY: 2.6, rotation: 16 },
              drop: 0.14,
              origin: "50% 50%",
              rest: -4,
            });
          });
        }
        if (stage === 2 && animate) {
          within("[data-author]").forEach((author) => {
            const avatar = author.querySelector("[data-avatar]");
            const name = author.querySelector("[data-name]");
            if (avatar)
              tl.fromTo(
                avatar,
                {
                  y: 70,
                  scaleX: 0.75,
                  scaleY: 1.25,
                  transformOrigin: "50% 100%",
                },
                {
                  y: 0,
                  scaleX: 1,
                  scaleY: 1,
                  duration: 0.7,
                  ease: "bounce.out",
                  clearProps: "transform,transformOrigin",
                },
                0,
              );
            if (name) {
              slam(tl, name, 0.2, { from: { y: -28 }, drop: 0.14 });
            }
          });
        }
        if (stage === 3) {
          const outcome = card.getAttribute("data-outcome");
          const plate = Array.from(card.children).find((c) =>
            c.hasAttribute("data-plate"),
          );
          if (animate) {
            within("[data-points]").forEach((points) => {
              slam(tl, points, 0, {
                from: { scaleX: 2, scaleY: 2, rotation: -8 },
                drop: 0.14,
                origin: "50% 50%",
              });
            });
            within("[data-bonus]").forEach((bonus) => {
              slam(tl, bonus, 0.5, {
                from: { scaleX: 2.8, scaleY: 2.8, rotation: -22 },
                drop: 0.16,
                origin: "50% 50%",
                rest: -4,
              });
              jolt(tl, card, 0.66, 4);
              tl.call(() => confetti.fire("sweep"), undefined, 0.66);
            });
          }
          // Outcome poses persist; a reconnect lands straight in them without moving.
          const winner = { scale: 1.05, y: -8, rotation: -1.2, zIndex: 2 };
          const loser = { scale: 0.96, y: 10, rotation: 1.5 };
          if (outcome === "winner" || outcome === "loser") {
            const pose = outcome === "winner" ? winner : loser;
            const lift = outcome === "winner" ? PLATE_REST + 6 : 2;
            if (animate) {
              tl.to(
                card,
                {
                  ...pose,
                  duration: outcome === "winner" ? 0.35 : 0.55,
                  ease: outcome === "winner" ? "back.out(4)" : "power2.out",
                },
                0.2,
              );
              if (plate)
                tl.to(
                  plate,
                  { x: lift, y: lift, duration: 0.35, ease: "power2.out" },
                  0.2,
                );
            } else {
              gsap.set(card, pose);
              if (plate) gsap.set(plate, { x: lift, y: lift });
            }
          }
        }
      });
      // A reconnect lands in the final poses without motion; keep no empty timeline.
      if (tl.getChildren(false).length === 0) tl.kill();
    },
    { scope: root, dependencies: [stage, reduced] },
  );

  return (
    <section ref={root} data-scene="reveal">
      {confetti.element}
      <h2
        className={`text-center text-lg font-heading sm:text-xl ${finalReveal ? "max-sm:leading-tight" : ""}`}
      >
        {state.prompt?.text ?? "Final favorites"}
      </h2>
      <div
        className={`grid gap-2 sm:mt-5 sm:grid-cols-2 sm:gap-4 ${finalReveal ? "mt-2 grid-cols-2" : "mt-3"}`}
      >
        {answers.map((answer: GameAnswer, index) => {
          const player = players.find((p) => p.id === answer.authorId);
          const outcome = stage >= 3 ? outcomeOf(answer) : undefined;
          return (
            <Slab
              key={answer.id}
              data-card=""
              data-outcome={outcome}
              className="h-full"
            >
              <article
                className={`relative flex h-full flex-col items-center justify-center overflow-hidden rounded-base border-2 border-border bg-secondary-background text-center sm:min-h-64 sm:px-5 sm:pt-14 sm:pb-5 ${finalReveal ? "gap-0.5 px-1 py-1 sm:gap-1" : "min-h-40 px-3 pt-11 pb-3"}`}
              >
                {/* Phones: rank and votes share one row; desktop keeps the corner sticker. */}
                <div
                  className={
                    finalReveal
                      ? "mb-1 flex min-h-7 items-center justify-center gap-2 sm:contents"
                      : "contents"
                  }
                >
                  {finalReveal && (
                    <p className="text-xs text-muted-foreground sm:mb-2 sm:text-sm">
                      #{index + 1}
                    </p>
                  )}
                  {stage >= 1 && (
                    <Slab
                      data-sticker=""
                      className={`sm:absolute sm:top-3 sm:left-3 ${finalReveal ? "relative" : "absolute top-3 left-3"}`}
                    >
                      <p className="rounded-base border-2 border-border bg-secondary px-2 py-0.5 text-sm font-heading sm:px-3 sm:py-1 sm:text-base">
                        {answer.votes ?? 0} votes
                      </p>
                    </Slab>
                  )}
                </div>
                <p
                  className={`font-heading break-words sm:text-xl ${finalReveal ? "text-sm leading-tight" : "text-lg"}`}
                >
                  {answer.text}
                </p>
                {/* Rows are reserved from the start so stages never grow the card. */}
                <div
                  className={`flex items-center justify-center sm:mt-4 sm:min-h-24 ${finalReveal ? "min-h-7" : "mt-2 min-h-10"}`}
                >
                  {stage >= 2 && (
                    <div
                      data-author=""
                      className="flex items-center gap-2 sm:flex-col sm:gap-1"
                    >
                      {player && (
                        <div
                          data-avatar=""
                          className={`sm:size-14 ${finalReveal ? "size-7" : "size-10"}`}
                        >
                          <PlayerAvatar
                            avatarId={player.avatarId}
                            name={answer.author ?? player.name}
                          />
                        </div>
                      )}
                      <p
                        data-name=""
                        className={`font-heading ${finalReveal ? "text-sm sm:text-base" : ""}`}
                      >
                        {answer.author}
                      </p>
                    </div>
                  )}
                </div>
                <div
                  className={`flex flex-wrap items-center justify-center gap-2 sm:mt-4 sm:min-h-12 sm:flex-col ${finalReveal ? "min-h-7" : "mt-2 min-h-8"}`}
                >
                  {stage >= 3 && (
                    <>
                      <Slab data-points="">
                        <p
                          className={`rounded-base border-2 border-border bg-main font-heading text-main-foreground sm:px-4 sm:py-2 sm:text-base ${finalReveal ? "px-2 py-0.5 text-sm" : "px-3 py-1"}`}
                        >
                          +{answer.points ?? 0} points
                        </p>
                      </Slab>
                      {Boolean(answer.bonus) && (
                        <Slab data-bonus="">
                          <p className="rounded-base border-2 border-border bg-secondary px-2 py-0.5 text-sm font-heading sm:px-3 sm:py-1 sm:text-base">
                            Clean sweep! +{answer.bonus}
                          </p>
                        </Slab>
                      )}
                    </>
                  )}
                </div>
              </article>
            </Slab>
          );
        })}
      </div>
    </section>
  );
}
