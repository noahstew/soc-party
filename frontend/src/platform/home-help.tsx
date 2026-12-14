"use client";

import { useRef, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { siteDescription, siteName } from "@/lib/site";

/** The home page's "?" button and the help modal it opens. */
export function HomeHelp() {
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  // showModal makes the page inert, but Tab can still reach the browser's own controls.
  // Close is the only control, so Tab always lands on it.
  function keepFocusInside(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== "Tab") return;
    event.preventDefault();
    closeButton.current?.focus();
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
        className="home-help m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-y-auto overscroll-contain rounded-base border-2 border-border bg-secondary-background text-foreground shadow-shadow outline-none"
        onKeyDown={keepFocusInside}
        // Safari does not focus clicked buttons, so it cannot restore focus by itself.
        onClose={() => trigger.current?.focus()}
      >
        <header className="sticky top-0 flex items-center justify-between gap-4 border-b-2 border-border bg-secondary-background px-5 py-3 sm:px-6">
          <h2 id="home-help-title" className="text-2xl font-heading">
            How to play
          </h2>
          <Button
            ref={closeButton}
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
        </div>
      </dialog>
    </>
  );
}
