import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import TermsPage, { metadata } from "./page";

describe("terms page", () => {
  it("is indexable with its own canonical URL", () => {
    expect(metadata.title).toEqual({ absolute: "Terms of Use | sonk.party" });
    expect(metadata.alternates?.canonical).toBe("/terms");
    expect(metadata.robots).toMatchObject({ index: true });
  });

  it("states the age, rules, report route and date", () => {
    render(<TermsPage />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Terms of Use",
    );
    expect(screen.getByText(/Last updated/)).toHaveTextContent("2026-12-14");
    expect(screen.getByText(/at least 13 years old/)).toBeInTheDocument();
    for (const heading of [
      "Playing fair",
      "Reporting a problem",
      "Limits on our liability",
      "Content and ownership",
      "Governing law",
    ])
      expect(
        screen.getByRole("heading", { name: heading }),
      ).toBeInTheDocument();
    expect(screen.getByText(/does not show ads today/)).toBeInTheDocument();
    expect(
      screen.getByText(/laws of the Province of Saskatchewan/),
    ).toBeInTheDocument();
    for (const link of screen.getAllByRole("link", {
      name: "support@sonk.party",
    }))
      expect(link).toHaveAttribute("href", "mailto:support@sonk.party");
  });
});
