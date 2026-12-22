import type { TopAnswer } from "@/lib/protocol";
import { siteName } from "@/lib/site";

const SIZE = 1080;
const INK = "#302c35";
const BORDER = "#504958";

type Measure = (text: string, size: number) => number;

const graphemes = (text: string) =>
  Array.from(new Intl.Segmenter().segment(text), ({ segment }) => segment);

function wrap(text: string, width: number, size: number, measure: Measure) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (measure(next, size) <= width) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    // A word wider than the card breaks between characters, never inside an emoji.
    for (const char of graphemes(word)) {
      if (line && measure(line + char, size) > width) {
        lines.push(line);
        line = "";
      }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** The largest text size, and its lines, that fits the box. */
export function fitText(
  text: string,
  box: { width: number; height: number; max: number; min: number },
  measure: Measure,
) {
  for (let size = box.max; ; size -= 2) {
    const lines = wrap(text, box.width, size, measure);
    const lineHeight = size * 1.2;
    if (lines.length * lineHeight <= box.height || size <= box.min)
      return { size, lines, lineHeight };
  }
}

/** Draws the card in the browser. Nothing is uploaded. */
export async function resultCard({
  prompt,
  text,
  author,
}: TopAnswer): Promise<File> {
  const logo = new Image();
  logo.src = "/logo.png";
  await logo.decode();

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  const family = getComputedStyle(document.body).fontFamily;
  const font = (weight: number, size: number) => {
    ctx.font = `${weight} ${size}px ${family}`;
  };

  const panel = (
    x: number,
    y: number,
    width: number,
    height: number,
    fill: string,
    shadow: number,
  ) => {
    for (const [offset, color] of [
      [shadow, BORDER],
      [0, fill],
    ] as const) {
      ctx.beginPath();
      ctx.roundRect(x + offset, y + offset, width, height, 28);
      ctx.fillStyle = color;
      ctx.fill();
    }
    ctx.lineWidth = 6;
    ctx.strokeStyle = BORDER;
    ctx.stroke();
  };
  const block = (
    value: string,
    weight: number,
    top: number,
    box: { width: number; height: number; max: number; min: number },
  ) => {
    const { size, lines, lineHeight } = fitText(value, box, (line, size) => {
      font(weight, size);
      return ctx.measureText(line).width;
    });
    font(weight, size);
    ctx.fillStyle = INK;
    const first = top + (box.height - lines.length * lineHeight) / 2;
    lines.forEach((line, index) =>
      ctx.fillText(line, SIZE / 2, first + (index + 0.5) * lineHeight),
    );
  };

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#c9e3f5";
  ctx.fillRect(0, 0, SIZE, SIZE);
  panel(48, 48, 970, 970, "#faf8f5", 14);
  ctx.drawImage(logo, SIZE / 2 - 210, 70, 420, 210);
  block(prompt, 600, 290, { width: 850, height: 190, max: 48, min: 20 });
  panel(98, 505, 870, 290, "#ff826f", 10);
  block(text, 800, 525, { width: 790, height: 250, max: 96, min: 32 });
  block(author, 800, 825, { width: 850, height: 80, max: 52, min: 28 });
  block(`Play free at ${siteName}`, 600, 920, {
    width: 850,
    height: 60,
    max: 36,
    min: 36,
  });

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw new Error("PNG encoding failed");
  return new File([blob], "sonk-top-answer.png", { type: "image/png" });
}
