import type { NextConfig } from "next";

// GitHub Pages serves the site from a sub-folder: BASE_PATH=/skal-energy.
const basePath = process.env.BASE_PATH ?? "";

const config: NextConfig = {
  output: "export",
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;
