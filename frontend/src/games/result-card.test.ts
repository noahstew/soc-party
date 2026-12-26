import { expect, it } from "vitest";
import { fitText } from "./result-card";

// Every character is half as wide as the font size.
const measure = (text: string, size: number) =>
  Array.from(text).length * size * 0.5;
const box = { width: 790, height: 250, max: 96, min: 32 };

it.each([
  ["words", "a fairly long answer that has forty-five char"],
  ["one unbroken word", "W".repeat(45)],
  ["short", "No"],
])("fits a 45-character answer inside its box: %s", (_, text) => {
  const { size, lines, lineHeight } = fitText(text, box, measure);
  expect(size).toBeGreaterThanOrEqual(32);
  expect(lines.length * lineHeight).toBeLessThanOrEqual(box.height);
  for (const line of lines)
    expect(measure(line, size)).toBeLessThanOrEqual(box.width);
  expect(lines.join("").replaceAll(" ", "")).toBe(text.replaceAll(" ", ""));
});

it("never splits a joined emoji", () => {
  const family = "👨‍👩‍👧";
  const { lines } = fitText(family.repeat(9), box, measure);
  expect(lines.length).toBeGreaterThan(1);
  for (const line of lines) expect(line.replaceAll(family, "")).toBe("");
});
