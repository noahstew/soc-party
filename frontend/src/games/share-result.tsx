import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import type { TopAnswer } from "@/lib/protocol";
import { useToast } from "@/lib/use-toast";
import { resultCard } from "./result-card";

function download(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  // Safari reads the URL after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Shares the game's top answer as an image: the share sheet on phones, else a download. */
export function ShareResult({ answer }: { answer: TopAnswer }) {
  const { notify } = useToast();
  const { prompt, text, author } = answer;
  const card = useRef<Promise<File> | null>(null);
  useEffect(() => {
    // Drawn before the tap: browsers only open the share sheet right after one.
    card.current = resultCard({ prompt, text, author });
    // A failure is reported when the player asks for the card.
    card.current.catch(() => {});
  }, [prompt, text, author]);

  const share = async () => {
    let file: File;
    try {
      card.current ??= resultCard(answer);
      file = await card.current;
    } catch {
      card.current = null; // The next tap tries again.
      notify("Could not make the image. Please try again.", "error");
      return;
    }
    const data = { files: [file] };
    if (
      window.matchMedia?.("(pointer: coarse)").matches &&
      navigator.canShare?.(data)
    ) {
      try {
        await navigator.share(data);
        return;
      } catch (error) {
        // The player closed the share sheet.
        if (error instanceof DOMException && error.name === "AbortError")
          return;
      }
    }
    download(file);
    notify("Top answer saved as an image.", "success");
  };

  return (
    <Button
      variant="neutral"
      className="mt-3 w-full sm:mt-6"
      onClick={() => void share()}
    >
      Share the top answer
    </Button>
  );
}
