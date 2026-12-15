import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SiteFooter } from "./site-footer";

describe("site footer", () => {
  it("links to support by email and to each game page", () => {
    render(<SiteFooter />);
    const nav = within(screen.getByRole("navigation", { name: "Site" }));
    expect(
      nav.getByRole("link", { name: "Feedback and support" }),
    ).toHaveAttribute("href", "mailto:support@sonk.party");
    expect(nav.getByRole("link", { name: "How to play sonk" })).toHaveAttribute(
      "href",
      "/games/sonk",
    );
    expect(nav.getByRole("link", { name: "Privacy" })).toHaveAttribute(
      "href",
      "/privacy",
    );
    expect(nav.getByRole("link", { name: "Terms" })).toHaveAttribute(
      "href",
      "/terms",
    );
  });

  it("uses plain links that stay in the tab order", () => {
    render(<SiteFooter />);
    for (const link of screen.getAllByRole("link")) {
      expect(link.tagName).toBe("A");
      expect(link).not.toHaveAttribute("tabindex");
    }
  });
});
