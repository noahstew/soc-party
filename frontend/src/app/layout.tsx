import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ServerWakeup } from "@/components/server-wakeup";
import { ToastProvider } from "@/components/ui/toast";

// The public API URL is read per request, not baked in at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  icons: {
    icon: { url: "/favicon.png", type: "image/png" },
    shortcut: "/favicon.png",
    apple: "/favicon.png",
  },
  title: "sonk.party — bring your friends",
  description:
    "Your home for original party games. Create a room, invite friends, and choose a game together.",
};
export const viewport: Viewport = {
  colorScheme: "light",
  themeColor: "#faf8f5",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <ToastProvider>
          <ServerWakeup
            apiURL={process.env.API_PUBLIC_URL ?? "http://localhost:8080"}
          />
          {children}
        </ToastProvider>
      </body>
    </html>
  );
}
