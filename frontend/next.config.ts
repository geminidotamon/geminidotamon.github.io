import type { NextConfig } from "next";

const isGithubPages = process.env.GITHUB_PAGES === "true";
const isCloudBuild = Boolean(process.env.VERCEL || process.env.CI);

const nextConfig: NextConfig = {
  ...(isCloudBuild
    ? {}
    : {
        experimental: {
          turbopackPluginRuntimeStrategy: "forceWorkerThreads",
        },
      }),
  ...(isGithubPages
    ? {
        output: "export" as const,
        images: {
          unoptimized: true,
        },
        ...(process.env.NEXT_PUBLIC_BASE_PATH
          ? { basePath: process.env.NEXT_PUBLIC_BASE_PATH }
          : {}),
      }
    : {}),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  ...(isGithubPages
    ? {}
    : {
        async rewrites() {
          const backendUrl = process.env.BACKEND_URL || "http://127.0.0.1:8000";
          return [
            {
              source: "/api/:path*",
              destination: `${backendUrl}/api/:path*`,
            },
          ];
        },
      }),
};

export default nextConfig;
