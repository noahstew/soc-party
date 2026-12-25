"use client";

import { useEffect, useRef, useState } from "react";
import type { ClientMessage, GamePrompt } from "@/lib/protocol";
import { Button } from "@/components/ui/button";

/** One prompt and its answer box: saves drafts while typing and locks on submit. */
export function AnswerEditor({
  prompt,
  onSend,
  takeFocus = false,
}: {
  prompt: GamePrompt;
  onSend: (message: ClientMessage) => void;
  /** Move focus here when the previous answer's editor took it away with it. */
  takeFocus?: boolean;
}) {
  const [text, setText] = useState(prompt.draft ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // Only when focus fell to the page, so it never jumps out of another control.
    // Browsers may still report the removed element until their focus fixup runs.
    const active = document.activeElement;
    const lost = !active || active === document.body || !active.isConnected;
    if (takeFocus && lost) input.current?.focus();
  }, [takeFocus]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const submit = () => {
    if (prompt.submitted || text.trim().length === 0) return;
    if (timer.current) clearTimeout(timer.current);
    onSend({
      type: "submit_answer",
      payload: { promptId: prompt.id, text },
    });
  };
  const update = (raw: string) => {
    const value = Array.from(raw.replace(/[\r\n\u2028\u2029]/g, ""))
      .slice(0, 45)
      .join("");
    setText(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(
      () =>
        onSend({
          type: "update_draft",
          payload: { promptId: prompt.id, text: value },
        }),
      250,
    );
  };
  return (
    // A form, so Enter in the box submits like any single-field form.
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label className="block font-heading" htmlFor={`answer-${prompt.id}`}>
        {prompt.text}
      </label>
      <input
        ref={input}
        type="text"
        id={`answer-${prompt.id}`}
        value={text}
        disabled={prompt.submitted}
        maxLength={90}
        onChange={(event) => update(event.target.value)}
        className="mt-2 w-full rounded-base border-2 border-border bg-input-background p-3 focus-visible:outline-2 focus-visible:outline-offset-2"
      />
      <div className="mt-2 flex items-center justify-between">
        <span className="text-sm text-muted-foreground">
          {Array.from(text).length}/45
        </span>
        <Button
          type="submit"
          disabled={prompt.submitted || text.trim().length === 0}
        >
          {prompt.submitted ? "Submitted" : "Submit answer"}
        </Button>
      </div>
    </form>
  );
}
