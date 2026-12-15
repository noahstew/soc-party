import type { MetadataRoute } from "next";
import { games } from "@/games/catalog";
import { siteURL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: siteURL },
    ...games.map((game) => ({ url: `${siteURL}/games/${game.id}` })),
    { url: `${siteURL}/terms` },
    { url: `${siteURL}/privacy` },
  ];
}
