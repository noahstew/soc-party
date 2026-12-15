/**
 * Automatic reconnection stops this long after the connection was first lost. It
 * outlasts a free-host cold start (about 60 seconds) and the server's 60-second
 * grace for a dropped seat, so by then the server has either answered or is down.
 * The reasoning is in docs/DECISIONS.md.
 */
export const reconnectBudgetMs = 90_000;

/** Waits 1, 2 and 3 seconds, then every 5 seconds. */
export function retryDelayMs(attempt: number): number {
  return attempt <= 3 ? attempt * 1000 : 5000;
}

/**
 * Returns how long to wait before retry number `attempt`, or null once the next try
 * would start after the budget. `minimumMs` honors a server's Retry-After.
 */
export function nextRetryDelay(
  attempt: number,
  elapsedMs: number,
  minimumMs = 0,
): number | null {
  const delay = Math.max(retryDelayMs(attempt), minimumMs);
  return elapsedMs + delay <= reconnectBudgetMs ? delay : null;
}

/**
 * What a failed reconnect request means for the saved seat:
 * - gone: the server says the room or seat no longer exists, or the token is
 *   invalid or expired (404 and 401). Clear the saved session.
 * - refused: another client error that retrying cannot fix. Stop, but keep it.
 * - transient: no answer about the session (5xx, 408, 429, a network error, a
 *   timeout or an unreadable response). Keep it and try again.
 */
export type ReconnectFailure = "gone" | "refused" | "transient";

export function classifyStatus(status: number | null): ReconnectFailure {
  if (status === 401 || status === 404) return "gone";
  if (status === null || status === 408 || status === 429 || status >= 500)
    return "transient";
  return status >= 400 ? "refused" : "transient";
}
