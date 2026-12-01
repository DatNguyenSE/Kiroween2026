import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The e2e server uses its own build folder so it can run next to a local `npm run dev`.
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  // Native binaries and the WASM database must stay outside the bundle.
  serverExternalPackages: ["@electric-sql/pglite", "ffmpeg-static", "ffprobe-static"],
  // Keep the deployed function under the Vercel bundle limit: only the Linux
  // x64 ffprobe binary is needed there (Requirement 14.4).
  outputFileTracingExcludes: {
    "*": [
      "node_modules/ffprobe-static/bin/darwin/**",
      "node_modules/ffprobe-static/bin/win32/**",
      "node_modules/ffprobe-static/bin/linux/ia32/**",
      "node_modules/@electric-sql/pglite/dist/**/*.map",
      ".local-db/**",
      ".local-storage/**",
      "fixtures/**",
    ],
  },
  outputFileTracingIncludes: {
    "/api/uploads/complete": [
      "node_modules/ffmpeg-static/index.js",
      "node_modules/ffmpeg-static/package.json",
      "node_modules/ffmpeg-static/ffmpeg",
      "node_modules/ffprobe-static/index.js",
      "node_modules/ffprobe-static/package.json",
      "node_modules/ffprobe-static/bin/linux/x64/**",
    ],
  },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      {
        // Card links are private: never cache or index them.
        source: "/c/:token",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

export default nextConfig;
