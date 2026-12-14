"use client";

import Link from "next/link";
import { useRef, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { games } from "@/games/catalog";
import { siteDescription, siteName } from "@/lib/site";

/** The home page's "?" button and the help modal it opens. */
export function HomeHelp() {
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  // showModal makes the page inert, but Tab can still reach the browser's own controls.
  function keepFocusInside(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== "Tab") return;
    const controls =
      event.currentTarget.querySelectorAll<HTMLElement>("button, a[href]");
    const first = controls[0];
    const last = controls[controls.length - 1];
    const active = document.activeElement;
    // Clicking the text focuses the dialog itself, so treat that as an edge too.
    const atEdge =
      active === event.currentTarget ||
      active === (event.shiftKey ? first : last);
    if (!atEdge) return;
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }

  return (
    <>
      <Button
        ref={trigger}
        variant="neutral"
        size="icon-lg"
        aria-label="How to play"
        aria-haspopup="dialog"
        className="absolute top-4 right-4 z-40 text-xl"
        onClick={() => dialog.current?.showModal()}
      >
        <span aria-hidden="true">?</span>
      </Button>
      <dialog
        ref={dialog}
        tabIndex={-1}
        aria-labelledby="home-help-title"
        className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-y-auto overscroll-contain rounded-base border-2 border-border bg-secondary-background text-foreground shadow-shadow outline-none backdrop:bg-overlay"
        onKeyDown={keepFocusInside}
        // Safari does not focus clicked buttons, so it cannot restore focus by itself.
        onClose={() => trigger.current?.focus()}
      >
        <header className="sticky top-0 flex items-center justify-between gap-4 border-b-2 border-border bg-secondary-background px-5 py-3 sm:px-6">
          <h2 id="home-help-title" className="text-2xl font-heading">
            How to play
          </h2>
          <Button
            variant="noShadow"
            size="icon-lg"
            aria-label="Close"
            className="bg-secondary"
            onClick={() => dialog.current?.close()}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
            >
              <path d="m6 6 12 12m0-12L6 18" />
            </svg>
          </Button>
        </header>
        <div className="space-y-6 px-5 py-5 sm:px-6">
          <section aria-labelledby="home-help-site">
            <h3 id="home-help-site" className="text-lg font-heading">
              What is {siteName}?
            </h3>
            <p className="mt-1">{siteDescription}</p>
          </section>
          <section aria-labelledby="home-help-join">
            <h3 id="home-help-join" className="text-lg font-heading">
              Joining friends
            </h3>
            <p className="mt-1">
              Got a room code? Enter your name, press Continue, then type the
              six-character code and press Connect. Got a link? Open it, pick a
              name if asked, and you are in.
            </p>
          </section>
          {games.map((game) => (
            <section key={game.id} aria-labelledby={`home-help-${game.id}`}>
              <h3 id={`home-help-${game.id}`} className="text-lg font-heading">
                {game.title}: {game.tagline.toLowerCase()}
              </h3>
              <ol className="mt-3 space-y-3">
                {game.steps.map((step, index) => (
                  <li key={step.title} className="flex gap-3">
                    <span
                      aria-hidden="true"
                      className="flex size-8 shrink-0 items-center justify-center rounded-base border-2 border-border bg-main font-heading"
                    >
                      {index + 1}
                    </span>
                    <div>
                      <h4 className="font-heading">{step.title}</h4>
                      <p>{step.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <dl className="mt-5 space-y-3">
                {game.faq.map(({ question, answer }) => (
                  <div key={question}>
                    <dt className="font-heading">{question}</dt>
                    <dd>{answer}</dd>
                  </div>
                ))}
              </dl>
              {/* A new tab keeps the name and code already typed on this page. */}
              <Link
                href={`/games/${game.id}`}
                target="_blank"
                className="mt-5 inline-block font-heading text-main-ink underline"
              >
                More about {game.title} (opens in a new tab)
              </Link>
            </section>
          ))}
        </div>
      </dialog>
    </>
  );
}
