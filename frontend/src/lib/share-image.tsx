import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

/** The 1200x630 link-preview card: a logo from public/ above one line of text. */
export async function shareImage(logo: string, text: string) {
  const file = await readFile(join(process.cwd(), "public", logo));
  const src = `data:image/png;base64,${file.toString("base64")}`;
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        padding: 48,
        background: "#c9e3f5",
      }}
    >
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#faf8f5",
          border: "6px solid #504958",
          borderRadius: 28,
          boxShadow: "14px 14px 0 0 #504958",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- rendered to a PNG, not the DOM */}
        <img src={src} alt="" width={760} height={380} />
        <div style={{ display: "flex", fontSize: 42, color: "#302c35" }}>
          {text}
        </div>
      </div>
    </div>,
    { width: 1200, height: 630 },
  );
}
