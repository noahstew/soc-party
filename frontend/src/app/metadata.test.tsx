import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { games } from "@/games/catalog";
import GamePage, {
  generateMetadata as gameMetadata,
} from "./games/[gameId]/page";
import { generateMetadata as lobbyMetadata } from "./lobby/page";
import { metadata as homeMetadata } from "./page";
import robots from "./robots";
import sitemap from "./sitemap";

const params = (gameId: string) => ({ params: Promise.resolve({ gameId }) });

describe("search and share metadata", () => {
  it("makes the home page indexable with a canonical URL", () => {
    expect(homeMetadata.alternates?.canonical).toBe("/");
    expect(homeMetadata.robots).toMatchObject({ index: true });
  });

  it("derives metadata from the game", async () => {
    const metadata = await gameMetadata(params("zinger"));
    expect(metadata.title).toEqual({
      absolute: "Zinger — The funny-answer party game | sonk.party",
    });
    expect(metadata.alternates?.canonical).toBe("/games/zinger");
    expect(metadata.openGraph?.images).toMatchObject([{ url: "/og/zinger" }]);
  });

  it("rejects unknown games", async () => {
    await expect(gameMetadata(params("nope"))).rejects.toThrow();
    await expect(GamePage(params("nope"))).rejects.toThrow();
  });

  it("names the room in invite previews without indexing it", async () => {
    const metadata = await lobbyMetadata({
      searchParams: Promise.resolve({ room: "abcdef" }),
    });
    expect(metadata.openGraph?.title).toBe("Join room ABCDEF on sonk.party");
    expect(metadata.robots).toMatchObject({ index: false });
    expect(metadata.alternates).toBeUndefined();
  });

  it.each(["<script>", "ABCDEFG", ["ABCDEF", "GHJKLM"]])(
    "ignores the malformed room code %s",
    async (room) => {
      const metadata = await lobbyMetadata({
        searchParams: Promise.resolve({ room }),
      });
      expect(metadata.openGraph?.title).toBe("Join a room on sonk.party");
    },
  );

  it("lists every game in the sitemap, and robots points to it", () => {
    expect(sitemap().map((entry) => entry.url)).toEqual([
      "https://sonk.party",
      ...games.map((game) => `https://sonk.party/games/${game.id}`),
      "https://sonk.party/terms",
      "https://sonk.party/privacy",
    ]);
    expect(robots().sitemap).toBe("https://sonk.party/sitemap.xml");
  });

  it("renders the rules, a way to play and valid structured data", async () => {
    const { container } = render(await GamePage(params("zinger")));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Zinger",
    );
    expect(screen.getByRole("link", { name: "Play Zinger" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    const script = container.querySelector(
      'script[type="application/ld+json"]',
    );
    expect(JSON.parse(script?.textContent ?? "")).toMatchObject({
      "@type": "VideoGame",
      name: "Zinger",
    });
  });
});
