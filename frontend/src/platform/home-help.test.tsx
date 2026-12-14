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
  fireEvent.click(screen.getByRole("button", { name: "How to play" }));
  return screen.getByRole("dialog", { name: "How to play" });
}

describe("home help", () => {
  it("opens a labelled modal explaining the site, joining and each game", () => {
    renderEntry();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const help = openHelp();
    expect(help).toHaveTextContent(/each on your own device/);
    expect(help).toHaveTextContent(/no account, no host screen/i);
    expect(help).toHaveTextContent(/create a room and send the link/);
    expect(help).toHaveTextContent(/type the six-character code/);
    expect(help).toHaveTextContent(/Got a link\? Open it/);
    expect(help).toHaveTextContent(/3 to 8 players/);
    for (const game of games) {
      for (const step of game.steps) expect(help).toHaveTextContent(step.text);
      for (const { answer } of game.faq) expect(help).toHaveTextContent(answer);
      expect(
        within(help).getByRole("link", {
          name: new RegExp(`More about ${game.title}`),
        }),
      ).toHaveAttribute("href", `/games/${game.id}`);
    }
  });

  it("closes with the close button and returns focus to the icon", () => {
    renderEntry();
    const help = openHelp();
    fireEvent.click(within(help).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "How to play" })).toHaveFocus();
  });

  it("wraps Tab between the first and last controls", () => {
    renderEntry();
    const help = openHelp();
    const close = within(help).getByRole("button", { name: "Close" });
    const links = within(help).getAllByRole("link");
    const last = links[links.length - 1]!;
    expect(close).toHaveFocus();
    fireEvent.keyDown(close, { key: "Tab", shiftKey: true });
    expect(last).toHaveFocus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(close).toHaveFocus();
    help.focus();
    fireEvent.keyDown(help, { key: "Tab" });
    expect(close).toHaveFocus();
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
      screen.queryByRole("button", { name: "How to play" }),
    ).not.toBeInTheDocument();
  });
});
