import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_OSAN_WEB: process.env.VERCEL || process.env.OSAN_WEB_DEMO === "1" ? "1" : "0",
  },
  turbopack: {
    rules: {
      "*.css": {
        // Renaming CSS modules to *.css would drop their class names.
        condition: { not: { path: /\.module\.css$/ } },
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
