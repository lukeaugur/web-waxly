import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["better-sqlite3"],
  logging: {
    browserToTerminal: "error",
  },
};

export default nextConfig;
