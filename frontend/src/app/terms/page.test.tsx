import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { supportEmail } from "@/lib/site";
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
    expect(screen.getByText(/Last updated/)).toHaveTextContent("2026-12-15");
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

  it("says 18+ packs are for adults and the room owner picks packs", () => {
    render(<TermsPage />);
    const rooms = screen
      .getByRole("heading", { name: "Rooms" })
      .closest("section");
    expect(rooms).not.toBeNull();
    expect(rooms).toHaveTextContent(
      /such as “Mature \(18\+\)”, are for adults only/,
    );
    expect(rooms).toHaveTextContent(/room owner chooses the packs/);
    expect(rooms).toHaveTextContent(/under 18 must not play with these packs/);
  });

  it("has an accessibility statement with its limits and a contact", () => {
    render(<TermsPage />);
    const section = screen
      .getByRole("heading", { name: "Accessibility" })
      .closest("section");
    expect(section).not.toBeNull();
    const statement = within(section as HTMLElement);
    expect(section).toHaveTextContent(/keyboard alone/);
    expect(section).toHaveTextContent(/reduced-motion setting/);
    expect(section).toHaveTextContent(/time limits that cannot be extended/);
    expect(section).toHaveTextContent(/automated axe scans/);
    expect(section).toHaveTextContent(
      /not been tested with screen readers or with Windows high-contrast mode/,
    );
    expect(statement.getByRole("link", { name: supportEmail })).toHaveAttribute(
      "href",
      `mailto:${supportEmail}`,
    );
  });
});
