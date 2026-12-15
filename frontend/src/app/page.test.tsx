import { ToastProvider } from "@/components/ui/toast";
import type { ReactNode } from "react";
import { render as rtlRender, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import Home from "./page";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

describe("home", () => {
  it("shows only the branded player-name card and help icon without diagnostic fetches", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    render(<Home />);
    expect(
      screen.getByRole("button", { name: "Continue" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: "Player Name" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("textbox", { name: "Room Code" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Create Room" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Help" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    // The only links on the entry card are the Terms and Privacy notice under Continue.
    expect(
      screen.getAllByRole("link").map((link) => link.getAttribute("href")),
    ).toEqual(["/terms", "/privacy"]);
    expect(screen.getByRole("heading", { level: 1 })).toHaveAccessibleName(
      "sonk.party",
    );
    expect(screen.getByRole("img", { name: "sonk.party" })).toHaveAttribute(
      "width",
      "1024",
    );
    expect(screen.queryByText(/Great game nights/)).not.toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });
});

function render(ui: ReactNode) {
  return rtlRender(<ToastProvider>{ui}</ToastProvider>);
}
