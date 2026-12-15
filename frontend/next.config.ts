import type { NextConfig } from "next";

// The game was renamed from Zinger to sonk (#71). /games/zinger is already known to
// search engines, so it and its share image move permanently (308) to the new paths.
const legacyRedirects = [
  { source: "/games/zinger", destination: "/games/sonk", permanent: true },
  { source: "/og/zinger", destination: "/og/sonk", permanent: true },
];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  async redirects() {
    return legacyRedirects;
  },
};
export default nextConfig;
