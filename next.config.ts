import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allow the dev server to be reached through ngrok without cross-origin warnings.
  // Also allow phones on the same Wi-Fi (laptop's local IP), for `npm run dev:phone`.
  allowedDevOrigins: ["*.ngrok-free.app", "*.ngrok-free.dev", "*.ngrok.app", "*.ngrok.io", "192.168.*.*", "10.*.*.*", "172.*.*.*"],
  // The little Next.js "N" badge sat on top of the phone tab bar; errors still show if something breaks.
  devIndicators: false,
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
