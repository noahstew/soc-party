import type { Metadata } from "next";
import { pageMetadata, siteName } from "@/lib/site";
import Home from "../page";

export const dynamic = "force-dynamic";

// Invite links get their own share preview. Rooms are temporary, so never index them.
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ room?: string | string[] }>;
}): Promise<Metadata> {
  const { room } = await searchParams;
  const code =
    typeof room === "string" && /^[A-Z2-9]{6}$/i.test(room)
      ? room.toUpperCase()
      : null;
  return pageMetadata({
    title: code
      ? `Join room ${code} on ${siteName}`
      : `Join a room on ${siteName}`,
    description:
      "You're invited to a party game. Open the link, pick a name and play on your own device.",
    path: code ? `/lobby?room=${code}` : "/lobby",
    index: false,
  });
}

// Both entry routes use the same controller; in-place URL updates preserve its socket.
export default Home;
