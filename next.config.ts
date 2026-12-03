import type { NextConfig } from "next";

/**
 * next/image only optimizes remote images from listed origins: allow the media files under the
 * public storage URL. Read straight from process.env (an exception to the env rule): the config
 * loads before the app, after Next has read .env files. Unset, no remote image is allowed, and
 * pages show no product images anyway (src/lib/media/images.ts).
 */
function mediaRemotePatterns(): URL[] {
  const base = process.env.STORAGE_PUBLIC_BASE_URL?.trim().replace(/\/+$/, "");
  if (!base) return [];
  try {
    return [new URL(`${base}/media/**`)];
  } catch {
    // An invalid URL is reported by the env schema when the server starts
    return [];
  }
}

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  images: {
    remotePatterns: mediaRemotePatterns(),
  },
  partialPrefetching: true,
  experimental: {
    agentUpgrade: "security",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
