import { describe, expect, it } from "vitest";
import { findGame } from "@/games/catalog";
import nextConfig from "../../next.config";
import sitemap from "./sitemap";

describe("legacy game URLs", () => {
  it("permanently redirects the old Zinger page and share image to sonk", async () => {
    const redirects = await nextConfig.redirects!();
    expect(redirects).toEqual(
      expect.arrayContaining([
        {
          source: "/games/zinger",
          destination: "/games/sonk",
          permanent: true,
        },
        { source: "/og/zinger", destination: "/og/sonk", permanent: true },
      ]),
    );
  });

  it("points every redirect at a game that exists and leaves the old ID out of search", async () => {
    for (const { destination } of await nextConfig.redirects!()) {
      expect(findGame(destination.split("/").pop()!)).toBeDefined();
    }
    expect(findGame("zinger")).toBeUndefined();
    expect(
      sitemap()
        .map((entry) => entry.url)
        .join(" "),
    ).not.toMatch(/zinger/);
  });
});
