import type { Metadata } from "next";
import { JsonLd } from "@/components/json-ld";
import {
  pageMetadata,
  siteDescription,
  siteName,
  siteTitle,
  siteURL,
} from "@/lib/site";
import { RoomLobby } from "@/platform/room-lobby";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: siteTitle,
  description: siteDescription,
  path: "/",
});

export default function Home() {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-5xl flex-col justify-center px-4 py-8 sm:px-6 sm:py-12">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: siteName,
          url: siteURL,
          description: siteDescription,
        }}
      />
      <RoomLobby
        apiURL={process.env.API_PUBLIC_URL ?? "http://localhost:8080"}
      />
    </main>
  );
}
