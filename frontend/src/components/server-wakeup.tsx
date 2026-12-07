"use client";

import { useEffect } from "react";
import { useToast } from "@/lib/use-toast";

// Free hosting tiers sleep idle backends; a cold start can take a minute.
const SLOW_AFTER_MS = 1500;
const RETRY_MS = 2000;
const GIVE_UP_MS = 120_000;

/**
 * Probes the backend once per page load. A fast reply is silent; a slow one
 * shows a persistent "waking up" toast that turns into a success toast.
 */
export function ServerWakeup({ apiURL }: { apiURL: string }) {
  const { notify, dismiss } = useToast();

  useEffect(() => {
    let stopped = false;
    let shown = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const started = Date.now();
    const controller = new AbortController();

    const slow = setTimeout(() => {
      if (stopped) return;
      shown = true;
      notify("Waking up the server… this can take up to a minute.", "info", {
        persistent: true,
      });
    }, SLOW_AFTER_MS);

    const probe = async () => {
      try {
        // no-cors: any HTTP reply (even 503) resolves, only a down host throws.
        await fetch(`${apiURL}/healthz`, {
          mode: "no-cors",
          cache: "no-store",
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(10_000),
          ]),
        });
        if (stopped) return;
        clearTimeout(slow);
        if (shown) notify("Server connected. Let's play!", "success");
      } catch {
        if (stopped) return;
        if (Date.now() - started > GIVE_UP_MS) {
          clearTimeout(slow);
          notify(
            "Can't reach the server right now. Try reloading in a moment.",
            "error",
          );
          return;
        }
        retry = setTimeout(probe, RETRY_MS);
      }
    };
    void probe();

    return () => {
      stopped = true;
      controller.abort();
      clearTimeout(slow);
      clearTimeout(retry);
      if (shown) dismiss();
    };
  }, [apiURL, notify, dismiss]);

  return null;
}
