"use client";

import { useRef, type KeyboardEvent, type SyntheticEvent } from "react";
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

  function open() {
    const help = dialog.current;
    if (!help) return;
    delete help.dataset.closing;
    help.showModal();
  }

  // Fade out while still modal, then close. Safari and Firefox cannot keep a closed
  // dialog in the top layer, so closing first would drop the backdrop at once and
  // show the fading dialog behind the page.
  function requestClose() {
    const help = dialog.current;
    if (!help?.open || help.dataset.closing !== undefined) return;
    help.dataset.closing = "";
    help.getBoundingClientRect(); // Start the transition before listing it.
    const fades = help.getAnimations?.() ?? [];
    const finish = () => {
      if (help.dataset.closing !== undefined) help.close();
    };
    if (fades.length === 0) finish();
    else Promise.all(fades.map((fade) => fade.finished)).then(finish, finish);
  }

  // Escape: fade out like the close button instead of vanishing.
  function onCancel(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault();
    requestClose();
  }

  return (
    <>
      <Button
        ref={trigger}
        variant="neutral"
        size="icon-lg"
        aria-label="Help"
        aria-haspopup="dialog"
        className="absolute top-4 right-4 z-40 text-xl"
        onClick={open}
      >
        <span aria-hidden="true">?</span>
      </Button>
      <dialog
        ref={dialog}
        tabIndex={-1}
        aria-labelledby="home-help-title"
        className="home-help m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-y-auto overscroll-contain rounded-base border-2 border-border bg-secondary-background text-foreground shadow-shadow outline-none"
        onKeyDown={keepFocusInside}
        onCancel={onCancel}
        onClose={() => {
          delete dialog.current?.dataset.closing;
          // Safari does not focus clicked buttons, so it cannot restore focus by itself.
          trigger.current?.focus();
        }}
      >
        <header className="sticky top-0 flex items-center justify-between gap-4 border-b-2 border-border bg-secondary-background px-5 py-3 sm:px-6">
          <h2 id="home-help-title" className="text-2xl font-heading">
            Help
          </h2>
          <Button
            ref={closeButton}
            variant="noShadow"
            size="icon-lg"
            aria-label="Close"
            className="bg-secondary"
            onClick={requestClose}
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
