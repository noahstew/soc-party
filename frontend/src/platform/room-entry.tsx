"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useToast } from "@/lib/use-toast";

type RoomEntryProps = {
  name: string;
  code: string;
  busy: boolean;
  onNameChange: (name: string) => void;
  onCodeChange: (code: string) => void;
  onContinue?: () => void;
  onEnter: (action: "create" | "join") => void;
};

// No checkbox: the form collects no email or account details.
function PlayAgreement() {
  return (
    <p className="text-center text-sm text-muted-foreground">
      By playing you agree to the{" "}
      <Link
        href="/terms"
        className="text-foreground underline hover:text-main-ink"
      >
        Terms
      </Link>{" "}
      and{" "}
      <Link
        href="/privacy"
        className="text-foreground underline hover:text-main-ink"
      >
        Privacy Policy
      </Link>
      .
    </p>
  );
}

const inputStyle =
  "mt-3 w-full rounded-base border-2 border-border bg-input-background px-4 py-3 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-secondary-background disabled:cursor-not-allowed disabled:opacity-60";

export function RoomEntry({
  name,
  code,
  busy,
  onNameChange,
  onCodeChange,
  onEnter,
  onContinue,
}: RoomEntryProps) {
  const [flipped, setFlipped] = useState(false);
  const flipper = useRef<HTMLDivElement>(null);
  const frontFace = useRef<HTMLDivElement>(null);
  const backFace = useRef<HTMLDivElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const codeInput = useRef<HTMLInputElement>(null);
  const { notify, dismiss } = useToast();

  useLayoutEffect(() => {
    const face = flipped ? backFace.current : frontFace.current;
    const container = flipper.current;
    if (!face || !container) return;
    const resize = () => {
      container.style.height = `${face.offsetHeight}px`;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(face);
    return () => observer.disconnect();
  }, [flipped]);

  function continueToRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!name.trim() || Array.from(name.trim()).length > 12) {
      notify("Enter a name with 1–12 characters.", "error");
      nameInput.current?.focus();
      return;
    }
    dismiss();
    if (onContinue) {
      onContinue();
      return;
    }
    setFlipped(true);
    // Wait for React to remove inert from the next face before moving focus.
    requestAnimationFrame(() => codeInput.current?.focus());
  }

  return (
    <section
      aria-label="Room admission"
      className="room-entry mx-auto w-full max-w-lg"
    >
      <div ref={flipper} className="room-entry-flipper" data-flipped={flipped}>
        <Card
          ref={frontFace}
          className="room-entry-face gap-10 px-6 py-10 sm:px-10"
          inert={flipped}
          aria-hidden={flipped}
        >
          <h1 className="text-center">
            <Brand />
          </h1>
          <form
            noValidate
            onSubmit={continueToRoom}
            aria-busy={busy}
            className="space-y-6"
          >
            <div>
              <label htmlFor="player-name" className="font-heading">
                Player Name
              </label>
              <div className="relative">
                <input
                  ref={nameInput}
                  id="player-name"
                  autoComplete="nickname"
                  maxLength={24}
                  aria-describedby="player-name-count"
                  value={name}
                  onChange={(event) =>
                    onNameChange(
                      Array.from(event.target.value).slice(0, 12).join(""),
                    )
                  }
                  disabled={busy}
                  className={`${inputStyle} pr-20`}
                  placeholder="What other players will see you as"
                />
                <span
                  id="player-name-count"
                  className="pointer-events-none absolute right-4 top-1/2 mt-1.5 -translate-y-1/2 text-sm text-muted-foreground"
                >
                  {Array.from(name).length}/12
                </span>
              </div>
            </div>
            <Button
              type="submit"
              disabled={busy}
              className="group h-12 w-full text-base"
            >
              Continue
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="transition-transform group-hover:translate-x-1 group-focus-visible:translate-x-1 motion-reduce:transform-none motion-reduce:transition-none"
              >
                <path
                  d="M4 12h16m-6-6 6 6-6 6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </Button>
            <PlayAgreement />
          </form>
        </Card>
        <Card
          ref={backFace}
          className="room-entry-face room-entry-back gap-8 px-6 pt-4 pb-10 sm:px-10"
          inert={!flipped}
          aria-hidden={!flipped}
        >
          <div className="flex flex-col gap-5">
            <Button
              type="button"
              variant="noShadow"
              size="sm"
              disabled={busy}
              className="-ml-2 h-11 w-fit border-transparent bg-transparent px-2 text-muted-foreground hover:bg-input-background hover:text-foreground"
              onClick={() => {
                setFlipped(false);
                requestAnimationFrame(() => nameInput.current?.focus());
              }}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path
                  d="m14 6-6 6 6 6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              Back
            </Button>
            <Brand />
          </div>
          <form
            noValidate
            aria-busy={busy}
            className="space-y-6"
            onSubmit={(event) => {
              event.preventDefault();
              onEnter("join");
            }}
          >
            <div>
              <label htmlFor="room-code" className="font-heading">
                Room Code
              </label>
              <input
                ref={codeInput}
                id="room-code"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={6}
                value={code}
                onChange={(event) =>
                  onCodeChange(event.target.value.toUpperCase())
                }
                disabled={busy}
                className={`${inputStyle} font-mono uppercase tracking-widest`}
                placeholder="ABCDEF"
              />
            </div>
            <Button
              type="submit"
              disabled={busy}
              className="h-12 w-full text-base"
            >
              {busy ? "One moment…" : "Connect"}
            </Button>
            <div className="flex items-center gap-4 text-sm text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              <span>No room code?</span>
              <span className="h-px flex-1 bg-border" />
            </div>
            <Button
              type="button"
              variant="neutral"
              disabled={busy}
              onClick={() => onEnter("create")}
              className="h-12 w-full"
            >
              Create Room
            </Button>
            <PlayAgreement />
          </form>
        </Card>
      </div>
    </section>
  );
}
