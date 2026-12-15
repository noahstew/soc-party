// Plays real Zinger games against a running local stack with three browser players and
// records layout shift (CLS) per phase change. Method and results: docs/VERIFICATION.md.
//
//   cd scripts/measure-cls && npm ci && npx playwright install chromium
//   node measure.mjs --frontend http://localhost:3000 [--runs 2] [--sources] [--json out.json]
//
// The stack's ALLOWED_ORIGINS must include the --frontend origin. One game takes about
// 2.5 minutes. --sources lists the moved elements of each shift, with time since the scene
// change; "[control]" marks a button, link or input (or a box holding one).
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { chromium } from "playwright";

const { values: args } = parseArgs({
  options: {
    frontend: { type: "string", default: "http://localhost:3000" },
    runs: { type: "string", default: "1" },
    json: { type: "string" },
    sources: { type: "boolean", default: false },
    headed: { type: "boolean", default: false },
  },
});

// One game covers both phone sizes and reduced motion; each player sees a different side
// of every matchup (author or voter), as in a real game.
const PLAYERS = [
  { name: "Ava", viewport: { width: 390, height: 844 }, owner: true },
  { name: "Ben", viewport: { width: 375, height: 667 } },
  { name: "Cyd", viewport: { width: 390, height: 844 }, reducedMotion: true },
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Runs in the page before any app code. Marks every scene change and keeps every
// layout-shift entry, including those right after input (reported separately).
function instrument() {
  const marks = [];
  const shifts = [];
  const scene = () => {
    const tagged = document.querySelector("[data-scene]");
    let name = tagged?.getAttribute("data-scene");
    if (!name) {
      if (document.querySelector('input[id^="answer-"]')) name = "answering";
      else if (/All answers submitted/.test(document.body?.innerText ?? ""))
        name = "answering";
      else if (document.querySelector('[aria-label="Room lobby"]'))
        name = "lobby";
      else if (document.querySelector('[aria-label="Room admission"]'))
        name = "entry";
      else name = "other";
    }
    const round = /Round (\d)/.exec(
      document.querySelector("header [aria-live]")?.textContent ?? "",
    )?.[1];
    return round ? `R${round} ${name}` : name;
  };
  let current = null;
  const check = () => {
    const next = scene();
    if (next !== current) {
      current = next;
      marks.push({ t: performance.now(), scene: next });
    }
  };
  const describe = (node) => {
    if (!node || node.nodeType !== 1) return node?.nodeName ?? "?";
    const control =
      node.matches("button, input, a, select, textarea") ||
      Boolean(node.querySelector("button, input, a, select, textarea"));
    const text = (node.textContent ?? "").trim().replace(/\s+/g, " ");
    return `${control ? "[control] " : ""}<${node.tagName.toLowerCase()}${
      node.getAttribute("data-scene")
        ? ` data-scene=${node.getAttribute("data-scene")}`
        : ""
    }> ${text.slice(0, 40)}`;
  };
  new MutationObserver(check).observe(document, {
    childList: true,
    subtree: true,
    characterData: true,
  });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries())
      shifts.push({
        t: entry.startTime,
        value: entry.value,
        input: entry.hadRecentInput,
        sources: (entry.sources ?? []).map((source) => ({
          node: describe(source.node),
          control: describe(source.node).startsWith("[control]"),
          from: Math.round(source.previousRect.y),
          to: Math.round(source.currentRect.y),
        })),
      });
  }).observe({ type: "layout-shift", buffered: true });
  window.__cls = { marks, shifts };
}

async function newPlayer(browser, player) {
  const context = await browser.newContext({
    viewport: player.viewport,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    reducedMotion: player.reducedMotion ? "reduce" : "no-preference",
  });
  const page = await context.newPage();
  await page.addInitScript(instrument);
  return { ...player, context, page };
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

// A finger: waits a moment after a control appears, then taps it, like a player.
async function tap(locator) {
  await sleep(600);
  await locator.click({ timeout: 2000 });
}

async function play(player, done) {
  const { page } = player;
  let answers = 0;
  while (!done.value) {
    try {
      const input = page.locator('input[id^="answer-"]:enabled');
      const voting = page.locator('[data-scene="voting"]');
      const finalVoting = page.locator('[data-scene="final-voting"]');
      if (await input.count()) {
        await sleep(600);
        await input.fill(`${player.name} line ${++answers}`);
        await tap(page.getByRole("button", { name: "Submit answer" }));
      } else if (await voting.count()) {
        const submit = voting.getByRole("button", { name: "Submit vote" });
        const choices = voting.locator("button[aria-pressed]:enabled");
        if (await submit.count()) await tap(submit);
        else if (
          (await choices.count()) &&
          !(await voting.locator('button[aria-pressed="true"]').count())
        )
          await tap(choices.first());
      } else if (await finalVoting.count()) {
        const submit = finalVoting.getByRole("button", {
          name: "Submit votes",
        });
        const choices = finalVoting.locator("button[aria-pressed]:enabled");
        if (await submit.count()) await tap(submit);
        else if (await choices.count()) await tap(choices.first());
      }
    } catch {
      // The scene changed under us; look again.
    }
    await sleep(250);
  }
}

// Google's CLS: the largest burst, where a burst ends after a 1 s gap or 5 s total.
function sessionCLS(shifts) {
  let worst = 0;
  let sum = 0;
  let start = -Infinity;
  let last = -Infinity;
  for (const shift of shifts) {
    if (shift.t - last > 1000 || shift.t - start > 5000) {
      sum = 0;
      start = shift.t;
    }
    sum += shift.value;
    last = shift.t;
    worst = Math.max(worst, sum);
  }
  return worst;
}

const round3 = (value) => Math.round(value * 1000) / 1000;

function analyse({ marks, shifts }) {
  const counted = shifts.filter((shift) => !shift.input);
  const transitions = marks.map((mark, index) => {
    const end = marks[index + 1]?.t ?? Infinity;
    const within = shifts.filter((s) => s.t >= mark.t && s.t < end);
    const from = marks[index - 1]?.scene ?? "(load)";
    return {
      transition: `${from} -> ${mark.scene}`,
      // Without the round, so repeats of a transition can be compared.
      kind: `${from.replace(/^R\d /, "")} -> ${mark.scene.replace(/^R\d /, "")}`,
      cls: round3(
        within.filter((s) => !s.input).reduce((a, s) => a + s.value, 0),
      ),
      afterInput: round3(
        within.filter((s) => s.input).reduce((a, s) => a + s.value, 0),
      ),
      controlsMoved: within.some(
        (s) => !s.input && s.sources.some((source) => source.control),
      ),
      sources: within
        .filter((s) => !s.input)
        .flatMap((s) =>
          s.sources.map(
            (source) =>
              `+${Math.round(s.t - mark.t)} ms ${round3(s.value)} ${source.node} (y ${source.from}->${source.to})`,
          ),
        ),
    };
  });
  return {
    total: round3(counted.reduce((a, s) => a + s.value, 0)),
    totalWithInput: round3(shifts.reduce((a, s) => a + s.value, 0)),
    session: round3(sessionCLS(counted)),
    transitions,
  };
}

async function run(browser) {
  const players = [];
  for (const player of PLAYERS) players.push(await newPlayer(browser, player));
  const [owner, ...guests] = players;
  const code = await enter(owner);
  for (const guest of guests) await enter(guest, code);
  const start = owner.page.getByRole("button", { name: "Start game" });
  await start.waitFor();
  await owner.page.waitForFunction(
    () =>
      !document
        .evaluate(
          "//button[normalize-space()='Start game']",
          document,
          null,
          9,
        )
        .singleNodeValue?.hasAttribute("disabled"),
  );
  await tap(start);
  const done = { value: false };
  const loops = players.map((player) => play(player, done));
  // The podium ceremony ends on the final scores list.
  await Promise.all(
    players.map((player) =>
      player.page
        .getByRole("heading", { name: "Final scores" })
        .waitFor({ timeout: 6 * 60_000 }),
    ),
  );
  await sleep(2000);
  done.value = true;
  await Promise.all(loops);
  await tap(owner.page.getByRole("button", { name: "Return to lobby" }));
  await Promise.all(
    players.map((player) =>
      player.page.getByRole("region", { name: "Room lobby" }).waitFor(),
    ),
  );
  await sleep(1500);
  const results = [];
  for (const player of players) {
    const data = await player.page.evaluate(() => window.__cls);
    results.push({
      player: `${player.name} ${player.viewport.width}x${player.viewport.height}${player.reducedMotion ? " reduced motion" : ""}`,
      ...analyse(data),
    });
    await player.context.close();
  }
  return results;
}

function report(runs) {
  for (const [index, results] of runs.entries()) {
    console.log(`\n=== Run ${index + 1} ===`);
    for (const result of results) {
      console.log(
        `\n${result.player}: total ${result.total} (with input ${result.totalWithInput}), CLS (worst 5 s burst) ${result.session}`,
      );
      for (const t of result.transitions) {
        if (t.cls === 0 && t.afterInput === 0) continue;
        console.log(
          `  ${t.cls.toFixed(3).padStart(6)}${t.afterInput ? ` (+${t.afterInput} after input)` : ""}${t.controlsMoved ? "  controls moved" : ""}  ${t.transition}`,
        );
        if (args.sources)
          for (const source of t.sources.slice(0, 8))
            console.log(`           ${source}`);
      }
    }
  }
  // Worst occurrence of each kind of transition across players and runs.
  const worst = new Map();
  for (const results of runs)
    for (const result of results)
      for (const t of result.transitions) {
        const entry = worst.get(t.kind) ?? { kind: t.kind, max: 0, count: 0 };
        entry.max = Math.max(entry.max, t.cls);
        entry.count += 1;
        entry.controls ||= t.controlsMoved;
        worst.set(t.kind, entry);
      }
  console.log("\n=== Worst per transition (all players, all runs) ===");
  for (const entry of [...worst.values()].sort((a, b) => b.max - a.max))
    console.log(
      `  ${entry.max.toFixed(3).padStart(6)}  x${entry.count}${entry.controls ? "  controls moved" : ""}  ${entry.kind}`,
    );
}

const browser = await chromium.launch({ headless: !args.headed });
const runs = [];
try {
  for (let i = 0; i < Number(args.runs); i++) runs.push(await run(browser));
} finally {
  await browser.close();
}
report(runs);
if (args.json) writeFileSync(args.json, JSON.stringify(runs, null, 2));
