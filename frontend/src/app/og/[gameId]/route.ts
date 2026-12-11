import { findGame, games } from "@/games/catalog";
import { shareImage } from "@/lib/share-image";

// Rendered at build time for every known game; any other ID is a 404.
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return games.map((game) => ({ gameId: game.id }));
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ gameId: string }> },
) {
  const game = findGame((await params).gameId);
  if (!game) return new Response("Not found", { status: 404 });
  return shareImage(
    game.logo,
    `${game.tagline} for ${game.minPlayers}–${game.maxPlayers} players`,
  );
}
