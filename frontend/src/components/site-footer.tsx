import Link from "next/link";
import { games } from "@/games/catalog";
import { supportEmail } from "@/lib/site";

const linkStyle =
  "inline-flex min-h-6 items-center underline decoration-1 hover:text-foreground";

// Sits below each page's content, never fixed, so it cannot cover the game on phones.
export function SiteFooter() {
  return (
    <footer className="mx-auto w-full max-w-5xl px-4 pt-2 pb-6 text-sm text-muted-foreground sm:px-6">
      <nav aria-label="Site">
        <ul className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1">
          {games.map((game) => (
            <li key={game.id}>
              <Link href={`/games/${game.id}`} className={linkStyle}>
                How to play {game.title}
              </Link>
            </li>
          ))}
          <li>
            <Link href="/terms" className={linkStyle}>
              Terms
            </Link>
          </li>
          <li>
            <Link href="/privacy" className={linkStyle}>
              Privacy
            </Link>
          </li>
          <li>
            <a href={`mailto:${supportEmail}`} className={linkStyle}>
              Feedback and support
            </a>
          </li>
        </ul>
      </nav>
    </footer>
  );
}
