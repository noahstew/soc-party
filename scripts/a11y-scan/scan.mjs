// Accessibility checks against a running local stack: axe (WCAG 2.1 A and AA rules) on
// every page and every Zinger phase, plus scripted keyboard, focus, live-region and
// reduced-motion checks. Method and results: docs/VERIFICATION.md.
//
//   cd scripts/a11y-scan && npm ci && npx playwright install chromium
//   node scan.mjs --frontend http://localhost:3000 [--json out.json] [--headed]
//
// The stack's ALLOWED_ORIGINS must include the --frontend origin. A run plays one full
// game with three players (desktop keyboard-only owner, phone, phone with reduced motion)
// and takes about three minutes. Exits 1 if axe or a keyboard check fails.
import AxeBuilder from "@axe-core/playwright";
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { chromium } from "playwright";

const { values: args } = parseArgs({
  options: {
    frontend: { type: "string", default: "http://localhost:3000" },
    json: { type: "string" },
    headed: { type: "boolean", default: false },
  },
});

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const VIEWPORTS = {
  mobile: { width: 390, height: 844 },
  desktop: { width: 1280, height: 800 },
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------------------------------------------------------------- results

const scans = []; // { label, violations: [{ id, impact, help, nodes: [target] }] }
const checks = []; // { name, ok, detail }
const orders = []; // { label, stops: [{ desc, visible }] }
const liveLogs = []; // { player, entries }
const motion = []; // { player, scene, moving, animations }

function check(name, ok, detail = "") {
  checks.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

async function axe(page, label) {
  const result = await new AxeBuilder({ page })
    .withTags(TAGS)
    // The Next.js dev-mode indicator is not part of the app.
    .exclude("nextjs-portal")
    .analyze();
  const violations = result.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    nodes: violation.nodes.map((node) => node.target.join(" ")),
  }));
  scans.push({ label, violations });
  console.log(
    `axe   ${label}: ${violations.length ? violations.map((v) => `${v.id} x${v.nodes.length}`).join(", ") : "no violations"}`,
  );
}

// ---------------------------------------------------------------- in-page helpers

// Runs before app code: logs every change to a live region's text, so floods show up.
function instrument() {
  const entries = [];
  const live =
    '[aria-live]:not([aria-live="off"]), [role="status"], [role="alert"], [role="log"]';
  const last = new WeakMap();
  const note = (node) => {
    const element = node.nodeType === 1 ? node : node.parentElement;
    const region = element?.closest?.(live);
    if (!region) return;
    const text = (region.textContent ?? "").trim().replace(/\s+/g, " ");
    if (!text || last.get(region) === text) return;
    last.set(region, text);
    entries.push({ t: Math.round(performance.now()), text: text.slice(0, 80) });
  };
  new MutationObserver((records) => {
    for (const record of records) {
      note(record.target);
      for (const added of record.addedNodes) note(added);
    }
  }).observe(document, { childList: true, subtree: true, characterData: true });
  window.__live = entries;

  // Short description of the focused element: tag, role and accessible-ish name.
  const describe = () => {
    const el = document.activeElement;
    if (!el || el === document.body) return "body";
    const name =
      el.getAttribute("aria-label") ||
      (el.id && document.querySelector(`label[for="${el.id}"]`)?.textContent) ||
      el.textContent ||
      el.getAttribute("placeholder") ||
      "";
    const role = el.getAttribute("role");
    return `${el.tagName.toLowerCase()}${role ? `[${role}]` : ""} "${name.trim().replace(/\s+/g, " ").slice(0, 40)}"`;
  };
  const focusStyle = (el) => {
    const s = getComputedStyle(el);
    return [s.outlineStyle, s.outlineWidth, s.outlineColor, s.boxShadow].join("|");
  };
  window.__a11y = { describe, focusStyle };
}

// ---------------------------------------------------------------- keyboard helpers

const active = (page) => page.evaluate(() => window.__a11y.describe());

async function resetFocus(page) {
  await page.evaluate(() => {
    document.activeElement?.blur?.();
    document.body.tabIndex = -1;
    document.body.focus();
    document.body.removeAttribute("tabindex");
  });
}

/** Presses Tab until the focused element matches the selector and name pattern. */
async function tabTo(page, selector, name, { max = 60, shift = false } = {}) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press(shift ? "Shift+Tab" : "Tab");
    const hit = await page.evaluate(
      ([selector, source]) => {
        const el = document.activeElement;
        if (!el?.matches(selector)) return false;
        const text = `${el.getAttribute("aria-label") ?? ""} ${el.textContent ?? ""}`;
        return !source || new RegExp(source).test(text);
      },
      [selector, name?.source ?? ""],
    );
    if (hit) return true;
  }
  return false;
}

/** Walks the whole Tab order once and checks each stop shows a visible focus change. */
async function tabOrder(page, label, max = 50) {
  // Unfocused styles are read with nothing focused, after any transition has finished.
  await resetFocus(page);
  await sleep(300);
  await page.evaluate(() => {
    window.__unfocused = new Map();
    for (const el of document.querySelectorAll(
      "a[href], button, input, select, textarea, [tabindex], summary, dialog",
    ))
      window.__unfocused.set(el, window.__a11y.focusStyle(el));
  });
  const stops = [];
  let first = null;
  for (let i = 0; i < max; i++) {
    await page.keyboard.press("Tab");
    // Buttons transition their focus ring in; read it once it has arrived.
    await sleep(250);
    const stop = await page.evaluate(() => {
      const el = document.activeElement;
      const desc = window.__a11y.describe();
      // The Next.js dev-mode indicator ends the page's own order.
      if (!el || el === document.body || el.tagName === "NEXTJS-PORTAL")
        return { desc, key: "body" };
      el.dataset.a11yStop ??= String(Math.random()).slice(2);
      const before = window.__unfocused.get(el);
      const rect = el.getBoundingClientRect();
      return {
        desc,
        key: el.dataset.a11yStop,
        visible:
          before === undefined ? null : before !== window.__a11y.focusStyle(el),
        hidden:
          rect.width === 0 ||
          rect.height === 0 ||
          Boolean(el.closest('[aria-hidden="true"], [inert]')),
      };
    });
    if (stop.key === "body" || stop.key === first) break;
    first ??= stop.key;
    stops.push(stop);
  }
  orders.push({ label, stops });
  const noRing = stops.filter((stop) => stop.visible === false);
  const hidden = stops.filter((stop) => stop.hidden);
  check(
    `${label}: every Tab stop shows a visible focus change`,
    noRing.length === 0,
    noRing.map((stop) => stop.desc).join("; ") || `${stops.length} stops`,
  );
  check(
    `${label}: no Tab stop is hidden or inside aria-hidden/inert`,
    hidden.length === 0,
    hidden.map((stop) => stop.desc).join("; "),
  );
  check(
    `${label}: Tab order cycles back to the start (no trap)`,
    stops.length < max,
    `${stops.length} stops`,
  );
  return stops;
}

// ---------------------------------------------------------------- players

async function newPlayer(browser, player) {
  const context = await browser.newContext({
    viewport: VIEWPORTS[player.device],
    deviceScaleFactor: player.device === "mobile" ? 2 : 1,
    isMobile: player.device === "mobile",
    hasTouch: player.device === "mobile",
    reducedMotion: player.reducedMotion ? "reduce" : "no-preference",
  });
  const page = await context.newPage();
  await page.addInitScript(instrument);
  const label = `${player.device}${player.reducedMotion ? "-reduced" : ""}`;
  return { ...player, label, context, page, seen: new Set() };
}

async function enter(player, code) {
  const { page } = player;
  await page.goto(code ? `${args.frontend}/lobby?room=${code}` : args.frontend);
  await page.locator("#player-name").fill(player.name);
  await page.getByRole("button", { name: "Continue" }).click();
  if (!code) await page.getByRole("button", { name: "Create Room" }).click();
  await page.waitForURL(/room=[A-Z0-9]+/);
  await page.getByRole("region", { name: "Room lobby" }).waitFor();
  return new URL(page.url()).searchParams.get("room");
}

// ---------------------------------------------------------------- static pages

async function staticPages(browser) {
  for (const [device, viewport] of Object.entries(VIEWPORTS)) {
    const context = await browser.newContext({
      viewport,
      isMobile: device === "mobile",
      hasTouch: device === "mobile",
    });
    const page = await context.newPage();
    await page.addInitScript(instrument);
    for (const path of ["/", "/games/zinger", "/privacy", "/terms", "/nope"]) {
      await page.goto(`${args.frontend}${path}`);
      await page.waitForLoadState("networkidle");
      await axe(page, `${device} ${path}`);
    }

    // Home, keyboard: Tab order, then the help modal.
    await page.goto(args.frontend);
    await page.locator("#player-name").waitFor();
    await tabOrder(page, `${device} home`);
    await resetFocus(page);
    const help = await tabTo(page, "button", /Help/);
    check(`${device} help: "Help" button reachable by Tab`, help);
    await page.keyboard.press("Enter");
    await page.locator("dialog[open]").waitFor();
    await sleep(400);
    const inside = () =>
      page.evaluate(() => Boolean(document.activeElement?.closest("dialog[open]")));
    check(`${device} help: Enter opens it and focus moves inside`, await inside());
    await axe(page, `${device} / help modal`);
    let trapped = true;
    for (const key of ["Tab", "Tab", "Shift+Tab", "Tab"]) {
      await page.keyboard.press(key);
      trapped &&= await inside();
    }
    check(`${device} help: Tab and Shift+Tab stay inside the modal`, trapped);
    await page.keyboard.press("Escape");
    await sleep(300);
    check(
      `${device} help: Escape closes it and focus returns to "Help"`,
      !(await page.locator("dialog[open]").count()) &&
        /Help/.test(await active(page)),
      await active(page),
    );

    // Room entry: Enter submits the name, focus follows the card flip, Back returns.
    await page.locator("#player-name").focus();
    await page.keyboard.type("Kay");
    await page.keyboard.press("Enter");
    await sleep(800);
    check(
      `${device} entry: Enter on the name moves focus to the room code`,
      (await page.evaluate(() => document.activeElement?.id)) === "room-code",
      await active(page),
    );
    await axe(page, `${device} / room code (card flipped)`);
    await tabOrder(page, `${device} room code card`);
    await page.locator("#room-code").focus();
    const back = await tabTo(page, "button", /Back/, { shift: true, max: 5 });
    await page.keyboard.press("Enter");
    await sleep(800);
    check(
      `${device} entry: Back is reachable and returns focus to the name`,
      back &&
        (await page.evaluate(() => document.activeElement?.id)) === "player-name",
      await active(page),
    );
    await context.close();
  }
}

// ---------------------------------------------------------------- lobby

async function lobbyChecks(owner, guest, extra) {
  const { page } = owner;
  await axe(page, `${owner.label} lobby (owner)`);
  await axe(guest.page, `${guest.label} lobby (guest, Lobby tab)`);
  await tabOrder(page, `${owner.label} lobby (owner)`);

  // Mobile guest: the tab list moves with arrow keys.
  const tabs = guest.page.getByRole("tab");
  if (await tabs.count()) {
    await tabs.first().focus();
    await guest.page.keyboard.press("ArrowRight");
    await sleep(200);
    const selected = await guest.page.evaluate(
      () =>
        document.activeElement?.getAttribute("role") === "tab" &&
        document.activeElement.getAttribute("aria-selected") === "true" &&
        document.activeElement.textContent,
    );
    check(`${guest.label} lobby: ArrowRight moves to and selects the next tab`, selected, selected || "");
    await axe(guest.page, `${guest.label} lobby (guest, ${selected} tab)`);
    await guest.page.keyboard.press("ArrowRight");
    await sleep(200);
    await axe(guest.page, `${guest.label} lobby (guest, ${await guest.page.evaluate(() => document.activeElement?.textContent)} tab)`);
    await guest.page.keyboard.press("ArrowRight");
  }

  // Avatar change, keyboard only.
  await resetFocus(page);
  const avatar = page.getByAltText(`${owner.name} avatar`);
  const avatarBefore = await avatar.getAttribute("src");
  check(`${owner.label} lobby: "Next avatar" reachable`, await tabTo(page, "button", /Next avatar/));
  await page.keyboard.press("Enter");
  // The new avatar arrives in the next lobby update from the server.
  await page
    .waitForFunction(
      ([alt, before]) =>
        document.querySelector(`img[alt="${alt}"]`)?.getAttribute("src") !== before,
      [`${owner.name} avatar`, avatarBefore],
      { timeout: 3000 },
    )
    .catch(() => {});
  check(
    `${owner.label} lobby: Enter on "Next avatar" changes the avatar and keeps focus`,
    avatarBefore !== (await avatar.getAttribute("src")) &&
      /Next avatar/.test(await active(page)),
    await active(page),
  );

  // Kick, keyboard only.
  await resetFocus(page);
  check(
    `${owner.label} lobby: "Remove ${extra.name}" reachable`,
    await tabTo(page, "button", new RegExp(`Remove ${extra.name}`)),
  );
  await page.keyboard.press("Enter");
  await sleep(1000);
  check(
    `${owner.label} lobby: Enter removes the player; focus is not lost to <body>`,
    !(await page.getByRole("button", { name: `Remove ${extra.name}` }).count()) &&
      (await active(page)) !== "body",
    await active(page),
  );
  await extra.context.close();

  // Audio menu.
  for (const player of [owner, guest]) {
    const p = player.page;
    await resetFocus(p);
    const reach = await tabTo(p, "button", /Audio settings/);
    await p.keyboard.press("Enter");
    await sleep(200);
    check(
      `${player.label} audio: Enter on the gear opens the menu`,
      reach && (await p.locator("#audio-settings").count()) === 1,
    );
    await axe(p, `${player.label} audio menu open`);
    await p.keyboard.press("Tab");
    await p.keyboard.press("Tab");
    const slider = await p.evaluate(() => document.activeElement?.type === "range");
    const before = await p.evaluate(() => document.activeElement?.value);
    await p.keyboard.press("ArrowLeft");
    const after = await p.evaluate(() => document.activeElement?.value);
    check(
      `${player.label} audio: Tab reaches the music slider and arrows change it`,
      slider && before !== after,
      `${before} -> ${after}`,
    );
    await p.keyboard.press("ArrowRight");
    await p.getByText("Sound effects", { exact: true }).click();
    await sleep(200);
    check(
      `${player.label} audio: clicking the "Sound effects" label keeps the menu open (#10)`,
      (await p.locator("#audio-settings").count()) === 1,
    );
    await p.locator('#audio-settings input[type="range"]').last().click();
    await sleep(200);
    check(
      `${player.label} audio: clicking a slider keeps the menu open (#10)`,
      (await p.locator("#audio-settings").count()) === 1,
    );
    await p.keyboard.press("Escape");
    await sleep(200);
    check(
      `${player.label} audio: Escape closes it and focus returns to the gear`,
      !(await p.locator("#audio-settings").count()) &&
        /Audio settings/.test(await active(p)),
      await active(p),
    );
    await p.keyboard.press("Enter");
    for (let i = 0; i < 6; i++) await p.keyboard.press("Tab");
    await sleep(200);
    check(
      `${player.label} audio: tabbing out of the menu closes it`,
      !(await p.locator("#audio-settings").count()),
    );
  }
}

// ---------------------------------------------------------------- game

function sceneOf() {
  const tagged = document.querySelector("[data-scene]");
  let name = tagged?.getAttribute("data-scene");
  if (name === "podium" && [...document.querySelectorAll("h2")].some((h) => /Final scores/.test(h.textContent)))
    name = "final-scores";
  if (!name) {
    if (document.querySelector('input[id^="answer-"]')) name = "answering";
    else if (/All answers submitted/.test(document.body?.innerText ?? ""))
      name = "answered";
    else if (document.querySelector('[aria-label="Room lobby"]')) name = "lobby";
    else name = "other";
  }
  // Voting scenes are only interesting once the answers and clock are in.
  if (/voting/.test(name) && !document.querySelector('[aria-label$="seconds remaining"]'))
    name += "-intro";
  return name;
}

// Elements whose transform (moving) or only opacity (fading) changes within 300 ms, from
// CSS, WAAPI or GSAP. Fades are allowed with reduced motion; movement is not.
async function movement(page) {
  return page.evaluate(async () => {
    const els = [...document.querySelectorAll("main *")].filter(
      (el) => el.tagName !== "CANVAS",
    );
    const read = () => els.map((el) => getComputedStyle(el));
    const snap = (styles) => styles.map((s) => [s.transform, s.opacity]);
    const a = snap(read());
    await new Promise((r) => setTimeout(r, 300));
    const b = snap(read());
    const name = (el) =>
      `<${el.tagName.toLowerCase()}> ${(el.textContent ?? "").trim().slice(0, 30)}`;
    const moved = els.filter((_, i) => a[i][0] !== b[i][0]);
    const faded = els.filter((_, i) => a[i][0] === b[i][0] && a[i][1] !== b[i][1]);
    return {
      moving: moved.length,
      fading: faded.length,
      movers: moved.slice(0, 4).map(name),
      animations: document
        .getAnimations()
        .filter((anim) => anim.playState === "running").length,
    };
  });
}

async function keyboardAct(player, scene) {
  const { page } = player;
  if (scene === "answering") {
    const input = page.locator('input[id^="answer-"]:enabled');
    const id = await input.getAttribute("id");
    const focusedInput = (await page.evaluate(() => document.activeElement?.id)) === id;
    // Only a later question of the same round follows a submitted answer; the first box
    // of a round does not take focus when the phase starts.
    const later = await page.getByText(/Question [2-9] of/).count();
    if (!later)
      check(`${player.label} game: answer box reachable by Tab`, focusedInput || (await tabTo(page, "input", null)));
    else
      check(
        `${player.label} game: after submitting an answer, focus moves to the next answer box`,
        focusedInput,
        await active(page),
      );
    if (!(await page.evaluate((id) => document.activeElement?.id === id, id)))
      await page.locator(`#${id}`).focus();
    await page.keyboard.type(`Key line ${(player.answered ?? 0) + 1}`);
    const viaEnter = !player.answered;
    if (viaEnter) {
      // Enter in the answer box submits, like any single-field form.
      await page.keyboard.press("Enter");
      await page
        .locator(`#${id}`)
        .waitFor({ state: "detached", timeout: 5000 })
        .catch(() => {});
      check(
        `${player.label} game: Enter in the answer box submits it`,
        !(await page.locator(`#${id}:enabled`).count()),
      );
    } else {
      const reach = await tabTo(page, "button", /Submit answer/, { max: 5 });
      await page.keyboard.press("Enter");
      check(`${player.label} game: "Submit answer" reachable by Tab and Enter`, reach);
    }
    player.answered = (player.answered ?? 0) + 1;
    // Wait for the server to accept it, so the next look sees the next question.
    await page
      .locator(`#${id}`)
      .waitFor({ state: "detached", timeout: 5000 })
      .catch(() => {});
    await sleep(300);
  } else if (scene === "voting" || scene === "final-voting") {
    const section = page.locator(`[data-scene="${scene}"]`);
    const choices = section.locator("button[aria-pressed]:enabled");
    const submitName = scene === "voting" ? /Submit vote$/ : /Submit votes/;
    if (await section.getByRole("button", { name: submitName }).count()) {
      const reach = await tabTo(page, "button", submitName, { max: 20 });
      await page.keyboard.press("Enter");
      check(`${player.label} game: ${scene} submit reachable by Tab`, reach);
      await sleep(500);
    } else if ((await choices.count()) && !(await section.locator('button[aria-pressed="true"]').count())) {
      await resetFocus(page);
      const reach = await tabTo(page, "button[aria-pressed]:enabled", null, { max: 30 });
      await page.keyboard.press("Space");
      check(`${player.label} game: ${scene} answer reachable by Tab and chosen with Space`, reach);
      await sleep(300);
    }
  }
}

async function pointerAct(player, scene) {
  const { page } = player;
  if (scene === "answering") {
    await page.locator('input[id^="answer-"]:enabled').fill(`${player.name} line`);
    await page.getByRole("button", { name: "Submit answer" }).click({ timeout: 2000 });
  } else if (scene === "voting" || scene === "final-voting") {
    const section = page.locator(`[data-scene="${scene}"]`);
    const submit = section.getByRole("button", { name: scene === "voting" ? "Submit vote" : "Submit votes" });
    const choices = section.locator("button[aria-pressed]:enabled");
    if (await submit.count()) await submit.click({ timeout: 2000 });
    else if ((await choices.count()) && !(await section.locator('button[aria-pressed="true"]').count()))
      await choices.first().click({ timeout: 2000 });
  }
}

async function play(player, done) {
  const { page } = player;
  while (!done.value) {
    try {
      const scene = await page.evaluate(sceneOf);
      if (!player.seen.has(scene) && !/intro|other/.test(scene)) {
        player.seen.add(scene);
        await sleep(1200);
        await axe(page, `${player.label} game ${scene}`);
        const moved = await movement(page);
        // Only count it if the scene did not change while measuring.
        if ((await page.evaluate(sceneOf)) === scene)
          motion.push({ player: player.label, scene, ...moved });
      }
      if (player.keyboard) await keyboardAct(player, scene);
      else await pointerAct(player, scene);
    } catch {
      // The scene changed under us; look again.
    }
    await sleep(300);
  }
}

async function game(browser) {
  const players = [];
  for (const player of [
    { name: "Ava", device: "desktop", owner: true, keyboard: true },
    { name: "Ben", device: "mobile" },
    { name: "Cyd", device: "mobile", reducedMotion: true },
    { name: "Dee", device: "desktop" },
  ])
    players.push(await newPlayer(browser, player));
  const [owner, ben, cyd, dee] = players;
  const code = await enter(owner);
  for (const guest of [ben, cyd, dee]) await enter(guest, code);
  await owner.page.getByRole("button", { name: "Remove Dee" }).waitFor();
  await lobbyChecks(owner, ben, dee);
  const live = [owner, ben, cyd];

  await resetFocus(owner.page);
  await owner.page.waitForFunction(() => {
    const start = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Start game");
    return start && !start.disabled;
  });
  check(`${owner.label} lobby: "Start game" reachable by Tab`, await tabTo(owner.page, "button", /Start game/));
  await owner.page.keyboard.press("Enter");

  const done = { value: false };
  const loops = live.map((player) => play(player, done));
  await Promise.all(
    live.map((player) =>
      player.page.getByRole("heading", { name: "Final scores" }).waitFor({ timeout: 8 * 60_000 }),
    ),
  );
  await sleep(2500);
  done.value = true;
  await Promise.all(loops);
  await tabOrder(owner.page, `${owner.label} final scores`);
  await resetFocus(owner.page);
  check(`${owner.label} game: "Return to lobby" reachable by Tab`, await tabTo(owner.page, "button", /Return to lobby/));
  await owner.page.keyboard.press("Enter");
  await Promise.all(
    live.map((player) => player.page.getByRole("region", { name: "Room lobby" }).waitFor()),
  );
  for (const player of live) {
    liveLogs.push({ player: player.label, entries: await player.page.evaluate(() => window.__live) });
    await player.context.close();
  }
}

// ---------------------------------------------------------------- report

function report() {
  console.log("\n=== axe violations by rule ===");
  const byRule = new Map();
  for (const scan of scans)
    for (const v of scan.violations) {
      const entry = byRule.get(v.id) ?? { ...v, where: new Map() };
      for (const node of v.nodes) {
        const at = entry.where.get(node) ?? new Set();
        at.add(scan.label);
        entry.where.set(node, at);
      }
      byRule.set(v.id, entry);
    }
  if (!byRule.size) console.log(`  none in ${scans.length} scans`);
  for (const entry of byRule.values()) {
    console.log(`\n  ${entry.id} (${entry.impact}): ${entry.help}`);
    for (const [node, labels] of entry.where)
      console.log(`    ${node}\n      on: ${[...labels].join(", ")}`);
  }

  console.log("\n=== Tab orders ===");
  for (const order of orders) {
    console.log(`\n  ${order.label}`);
    for (const [i, stop] of order.stops.entries())
      console.log(`   ${String(i + 1).padStart(2)}. ${stop.desc}${stop.visible === false ? "  NO VISIBLE FOCUS" : ""}`);
  }

  console.log("\n=== Live-region announcements (text changes) ===");
  for (const log of liveLogs) {
    const { entries } = log;
    let worst = 0;
    for (let i = 0; i < entries.length; i++) {
      const inTen = entries.filter((e) => e.t >= entries[i].t && e.t < entries[i].t + 10_000).length;
      worst = Math.max(worst, inTen);
    }
    console.log(`\n  ${log.player}: ${entries.length} in the game, at most ${worst} in any 10 s`);
    for (const entry of entries) console.log(`    ${String(entry.t).padStart(7)} ms  ${entry.text}`);
    // A region ticking every second (a spoken countdown) would make 10.
    check(`${log.player}: live regions announce fewer than 10 times in any 10 s`, worst < 10, `${worst}`);
  }

  console.log("\n=== Motion per scene (elements moving / only fading in 300 ms; running CSS/WAAPI animations) ===");
  for (const m of motion) console.log(`  ${m.player.padEnd(15)} ${m.scene.padEnd(14)} moving ${m.moving}, fading ${m.fading}, animations ${m.animations}${m.movers.length ? `  ${m.movers.join("; ")}` : ""}`);
  const reduced = motion.filter((m) => m.player.endsWith("reduced"));
  check(
    "reduced motion: nothing moves when each scene settles",
    reduced.every((m) => m.moving === 0 && m.animations === 0),
    reduced.filter((m) => m.moving || m.animations).map((m) => m.scene).join(", "),
  );

  const failed = checks.filter((c) => !c.ok);
  console.log(
    `\n=== Summary: ${scans.length} axe scans, ${byRule.size} rules violated; ${checks.length - failed.length}/${checks.length} checks passed ===`,
  );
  for (const c of failed) console.log(`  FAIL ${c.name}${c.detail ? ` (${c.detail})` : ""}`);
  return byRule.size === 0 && failed.length === 0;
}

const browser = await chromium.launch({ headless: !args.headed });
let ok = false;
try {
  await staticPages(browser);
  await game(browser);
} finally {
  await browser.close();
  ok = report();
  if (args.json)
    writeFileSync(args.json, JSON.stringify({ scans, checks, orders, liveLogs, motion }, null, 2));
}
process.exit(ok ? 0 : 1);
