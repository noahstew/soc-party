import type { ElementType, HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/**
 * A cardboard cutout: children carry the border and fill, while a solid plate
 * behind them is the hard offset shadow. Motion moves the plate (transform only) so
 * the shadow can grow on lift and collapse on landing. Put visuals on a child, never
 * on the Slab itself, or the plate would paint over its background.
 */
export function Slab({
  as: Tag = "div",
  keep = true,
  className,
  children,
  ...props
}: HTMLAttributes<HTMLElement> & {
  as?: ElementType;
  /** Keep the plate as the item's shadow; false when the child has its own. */
  keep?: boolean;
}) {
  return (
    <Tag className={cn("relative isolate", className)} {...props}>
      <span
        aria-hidden="true"
        data-plate=""
        className="pointer-events-none absolute inset-0 -z-10 rounded-base bg-border"
        style={{ transform: "translate(5px, 5px)", opacity: keep ? 1 : 0 }}
      />
      {children}
    </Tag>
  );
}
