import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { browserStorageKeys } from "@/lib/site";
import PrivacyPage, { metadata } from "./page";

// Vitest runs from the frontend directory.
const sourceRoot = join(process.cwd(), "src");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)
      ? [path]
      : [];
  });
}

describe("privacy page", () => {
  it("is indexable with its own canonical URL", () => {
    expect(metadata.title).toEqual({ absolute: "Privacy Policy | sonk.party" });
    expect(metadata.alternates?.canonical).toBe("/privacy");
    expect(metadata.robots).toMatchObject({ index: true });
  });

  it("covers contact, retention, processors, children, rights and storage", () => {
    render(<PrivacyPage />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Privacy Policy",
    );
    expect(screen.getByText(/Last updated/)).toHaveTextContent("2026-12-22");
    for (const heading of [
      "Who we are",
      "What we collect and why",
      "Anonymous usage totals",
      "How long we keep it",
      "Who processes it and where",
      "Children",
      "Your rights",
      "Cookies and browser storage",
      "Changes to this policy",
    ])
      expect(
        screen.getByRole("heading", { name: heading }),
      ).toBeInTheDocument();
    expect(
      screen.getByText(/deleted 24 hours after the room was created/),
    ).toBeInTheDocument();
    expect(screen.getByText(/up to 6 more hours/)).toBeInTheDocument();
    for (const processor of ["Vercel", "Render", "Neon", "Cloudflare"])
      expect(screen.getByText(processor)).toBeInTheDocument();
    expect(screen.getByText(/13 or older/)).toBeInTheDocument();
    for (const { key } of browserStorageKeys)
      expect(screen.getByText(key)).toBeInTheDocument();
    for (const link of screen.getAllByRole("link", {
      name: "support@sonk.party",
    }))
      expect(link).toHaveAttribute("href", "mailto:support@sonk.party");
  });

  it("does not claim ads are shown", () => {
    render(<PrivacyPage />);
    expect(screen.getByText(/no ads, no tracking cookies/)).toBeInTheDocument();
    expect(screen.queryByText(/Google/)).not.toBeInTheDocument();
  });

  it("lists every browser storage key the code uses", () => {
    const used = new Set(
      // site.ts holds the list itself, so leave it out of the scan.
      sourceFiles(sourceRoot)
        .filter((file) => !file.endsWith(join("lib", "site.ts")))
        .flatMap((file) =>
          Array.from(
            readFileSync(file, "utf8").matchAll(
              /["'`](sonk-party\.[a-z-]+)["'`]/g,
            ),
            (match) => match[1],
          ),
        ),
    );
    expect([...used].sort()).toEqual(
      browserStorageKeys.map(({ key }) => key).sort(),
    );
  });
});
