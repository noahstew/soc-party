import type { Metadata } from "next";

// The canonical public origin. Search engines and share previews need absolute URLs.
export const siteURL = "https://sonk.party";
export const siteName = "sonk.party";
// One address for feedback, problem and content reports, and privacy requests.
export const supportEmail = "support@sonk.party";
export const siteTitle = "sonk.party — free online party games with friends";
export const siteDescription =
  "Free party games in your browser. Create a room, share the link and play together, each on your own device. No app, no account, no host screen.";

// Every key the site writes to browser storage, as listed on /privacy. A test checks the
// source for keys missing here.
export const browserStorageKeys = [
  {
    key: "sonk-party.guest",
    where: "Session storage (this tab only)",
    kind: "Strictly necessary",
    purpose:
      "The room code and a random reconnect token, so a reload or dropped connection puts you back in your game. Gone when you close the tab.",
  },
  {
    key: "sonk-party.name",
    where: "Local storage",
    kind: "User preference",
    purpose:
      "The last name you played with, so you do not have to type it again.",
  },
  {
    key: "sonk-party.music-volume",
    where: "Local storage",
    kind: "User preference",
    purpose: "Your music volume.",
  },
  {
    key: "sonk-party.effects-volume",
    where: "Local storage",
    kind: "User preference",
    purpose: "Your sound effects volume.",
  },
];

type PageMetadata = {
  title: string;
  description: string;
  path: string;
  image?: string;
  imageAlt?: string;
  index?: boolean;
};

/**
 * Complete metadata for one page. Next replaces openGraph and twitter as whole objects
 * instead of merging them with the layout's, so each page must provide all of both.
 */
export function pageMetadata({
  title,
  description,
  path,
  image = "/og",
  imageAlt = siteName,
  index = true,
}: PageMetadata): Metadata {
  const images = [{ url: image, width: 1200, height: 630, alt: imageAlt }];
  return {
    title: { absolute: title },
    description,
    // A canonical on a noindex page would send search engines mixed signals.
    ...(index ? { alternates: { canonical: path } } : {}),
    robots: index
      ? { index: true, follow: true, "max-image-preview": "large" }
      : { index: false, follow: true },
    openGraph: {
      type: "website",
      siteName,
      locale: "en_US",
      title,
      description,
      url: path,
      images,
    },
    twitter: { card: "summary_large_image", title, description, images },
  };
}
