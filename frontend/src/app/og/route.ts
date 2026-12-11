import { shareImage } from "@/lib/share-image";

// Rendered once at build time, when public/ is available.
export const dynamic = "force-static";

export function GET() {
  return shareImage(
    "logo.png",
    "Free party games. Your friends, your devices.",
  );
}
