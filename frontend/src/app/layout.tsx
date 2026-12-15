import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ServerWakeup } from "@/components/server-wakeup";
import { SiteFooter } from "@/components/site-footer";
import { ToastProvider } from "@/components/ui/toast";
import { siteDescription, siteName, siteTitle, siteURL } from "@/lib/site";

// The public API URL is read per request, not baked in at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  icons: {
    icon: { url: "/favicon.png", type: "image/png" },
    shortcut: "/favicon.png",
    apple: "/favicon.png",
  },
  metadataBase: new URL(siteURL),
  applicationName: siteName,
  title: { default: siteTitle, template: `%s | ${siteName}` },
  description: siteDescription,
  category: "games",
  // Stops iOS from turning room codes and scores into phone links.
  formatDetection: { telephone: false, address: false, email: false },
  appleWebApp: { title: siteName },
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
          <SiteFooter />
        </ToastProvider>
      </body>
    </html>
  );
}
