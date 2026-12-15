import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { games } from "@/games/catalog";
import { RoomLobby } from "./room-lobby";

vi.mock("next/navigation", () => ({
  usePathname: () => window.location.pathname,
}));

// jsdom has no modal dialogs. Escape, inertness and scrolling need a real browser.
beforeEach(() => {
  window.history.replaceState(null, "", "/");
  sessionStorage.clear();
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
    this.querySelector("button")?.focus();
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
});

function renderEntry() {
  render(
    <ToastProvider>
      <RoomLobby apiURL="http://localhost:8080" />
    </ToastProvider>,
  );
}

function openHelp() {
  fireEvent.click(screen.getByRole("button", { name: "Help" }));
  return screen.getByRole("dialog", { name: "Help" });
}

describe("home help", () => {
  it("opens a labelled modal covering only the site and joining friends", () => {
    renderEntry();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const help = openHelp();
    expect(help).toHaveTextContent(/each on your own device/);
    expect(help).toHaveTextContent(/no account, no host screen/i);
    expect(help).toHaveTextContent(/Create a room, share the link/);
    expect(help).toHaveTextContent(/type the six-character code/);
    expect(help).toHaveTextContent(/Got a link\? Open it/);
    // The game "sonk" shares its name with the sonk.party brand, which the help does name.
    for (const game of games)
      expect(help).not.toHaveTextContent(
        new RegExp(`\\b${game.title}\\b(?!\\.party)`, "i"),
      );
    expect(within(help).queryByRole("link")).not.toBeInTheDocument();
  });

  it("closes with the close button and returns focus to the icon", () => {
    renderEntry();
    const help = openHelp();
    fireEvent.click(within(help).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Help" })).toHaveFocus();
  });

  it("keeps Tab on the close button", () => {
    renderEntry();
    const help = openHelp();
    const close = within(help).getByRole("button", { name: "Close" });
    for (const shiftKey of [false, true]) {
      help.focus();
      expect(help).toHaveFocus();
      fireEvent.keyDown(help, { key: "Tab", shiftKey });
      expect(close).toHaveFocus();
      expect(fireEvent.keyDown(close, { key: "Tab", shiftKey })).toBe(false);
      expect(close).toHaveFocus();
    }
  });

  it("keeps the typed name, code and current step", () => {
    renderEntry();
    fireEvent.change(screen.getByLabelText("Player Name"), {
      target: { value: "Alex" },
    });
    const openAndClose = () =>
      fireEvent.click(
        within(openHelp()).getByRole("button", { name: "Close" }),
      );
    openAndClose();
    expect(screen.getByRole("textbox", { name: "Player Name" })).toHaveValue(
      "Alex",
    );
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Room Code" }), {
      target: { value: "bcdefg" },
    });
    openAndClose();
    expect(screen.getByRole("textbox", { name: "Room Code" })).toHaveValue(
      "BCDEFG",
    );
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("textbox", { name: "Player Name" })).toHaveValue(
      "Alex",
    );
  });

  it("stays off invite links", () => {
    window.history.replaceState(null, "", "/lobby?room=ABCDEF");
    renderEntry();
    expect(
      screen.getByRole("textbox", { name: "Player Name" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Help" }),
    ).not.toBeInTheDocument();
  });
});
