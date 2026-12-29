import type { NextConfig } from "next";
import { BASE } from "./lib/base";

const nextConfig: NextConfig = {
  // Static export for GitHub Pages, served under BASE.
  output: "export",
  basePath: BASE,
  // Each page as folder/index.html, which GitHub Pages serves without guessing.
  trailingSlash: true,
  images: { unoptimized: true },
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
