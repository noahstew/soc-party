import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PackLogo } from "./pack-logo";

describe("PackLogo", () => {
  it.each([
    ["original", "Original", "/sonk/packs/original.png"],
    ["nsfw", "Mature (18+)", "/sonk/packs/nsfw.png"],
  ])("shows the %s logo named by the pack title", (slug, title, src) => {
    render(<PackLogo slug={slug} title={title} />);
    const logo = screen.getByRole("img", { name: title });
    expect(decodeURIComponent(logo.getAttribute("src") ?? "")).toContain(src);
    expect(screen.queryByText(title)).not.toBeInTheDocument();
  });

  it.each(["future", "toString"])(
    "falls back to the title for a pack without a logo (%s)",
    (slug) => {
      render(<PackLogo slug={slug} title="Future Pack" />);
      expect(screen.getByText("Future Pack")).toBeInTheDocument();
      expect(screen.queryByRole("img")).not.toBeInTheDocument();
    },
  );
});
