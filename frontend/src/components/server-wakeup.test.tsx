import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { ServerWakeup } from "./server-wakeup";

function setup() {
  return render(
    <ToastProvider>
      <ServerWakeup apiURL="http://api.test" />
    </ToastProvider>,
  );
}
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("server wakeup toast", () => {
  it("stays silent when the server answers quickly", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({}));
    setup();
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(screen.queryByText(/Waking up/)).not.toBeInTheDocument();
    expect(screen.queryByText(/connected/)).not.toBeInTheDocument();
  });

  it("shows a persistent loading toast, then success once connected", async () => {
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        ++calls < 4
          ? Promise.reject(new TypeError("down"))
          : Promise.resolve({}),
      ),
    );
    setup();
    await act(() => vi.advanceTimersByTimeAsync(1600));
    expect(screen.getByText(/Waking up the server/)).toBeVisible();
    // Outlives the normal three-second timeout.
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(screen.getByText(/Waking up the server/)).toBeVisible();
    await act(() => vi.advanceTimersByTimeAsync(4000));
    expect(screen.getByText(/Server connected/)).toBeVisible();
    expect(screen.queryByText(/Waking up/)).not.toBeInTheDocument();
  });

  it("reports an error if the server never comes up", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("down")));
    setup();
    await act(() => vi.advanceTimersByTimeAsync(125_000));
    expect(screen.getByText(/Can't reach the server/)).toBeVisible();
  });
});
