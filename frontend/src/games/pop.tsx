import { useRef, type ElementType, type HTMLAttributes } from "react";
import { gsap, useGSAP, useReducedMotion } from "./motion";

/**
 * Status text and actions that arrive mid-scene grow out of their top edge with a
 * small overshoot instead of snapping in. `bump` re-pops when it changes (a count
 * ticking down). Transform only; reduced motion renders them plainly.
 */
export function Pop({
  as: Tag = "div",
  bump,
  children,
  ...props
}: HTMLAttributes<HTMLElement> & { as?: ElementType; bump?: unknown }) {
  const ref = useRef<HTMLElement>(null);
  const first = useRef(true);
  const reduced = useReducedMotion();
  useGSAP(
    () => {
      const entering = first.current;
      first.current = false;
      if (reduced || !ref.current) return;
      if (entering)
        gsap.fromTo(
          ref.current,
          { scaleY: 0.2, scaleX: 0.92, transformOrigin: "50% 0%" },
          {
            scaleY: 1,
            scaleX: 1,
            duration: 0.35,
            ease: "back.out(2.5)",
            clearProps: "transform",
          },
        );
      else
        gsap.fromTo(
          ref.current,
          { scale: 1.12, transformOrigin: "50% 50%" },
          {
            scale: 1,
            duration: 0.3,
            ease: "back.out(3)",
            clearProps: "transform",
          },
        );
    },
    { dependencies: [bump, reduced] },
  );
  return (
    <Tag ref={ref} {...props}>
      {children}
    </Tag>
  );
}
