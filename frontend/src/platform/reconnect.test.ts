import { describe, expect, it } from "vitest";
import {
  classifyStatus,
  nextRetryDelay,
  reconnectBudgetMs,
  retryDelayMs,
} from "./reconnect";

describe("reconnect policy", () => {
  it.each([
    [404, "gone"],
    [401, "gone"],
    [null, "transient"],
    [408, "transient"],
    [429, "transient"],
    [500, "transient"],
    [502, "transient"],
    [503, "transient"],
    [504, "transient"],
    [400, "refused"],
    [403, "refused"],
    [409, "refused"],
  ] as const)("treats %s as %s", (status, kind) => {
    expect(classifyStatus(status)).toBe(kind);
  });

  it("backs off 1, 2 and 3 seconds, then every 5 seconds", () => {
    expect([1, 2, 3, 4, 10].map(retryDelayMs)).toEqual([
      1000, 2000, 3000, 5000, 5000,
    ]);
  });

  it("stops when the next try would start after the budget", () => {
    expect(reconnectBudgetMs).toBe(90_000);
    expect(nextRetryDelay(20, 85_000)).toBe(5000);
    expect(nextRetryDelay(20, 85_001)).toBeNull();
    // A server's Retry-After is honored, but not past the budget.
    expect(nextRetryDelay(1, 0, 3000)).toBe(3000);
    expect(nextRetryDelay(1, 88_000, 3000)).toBeNull();
  });
});
