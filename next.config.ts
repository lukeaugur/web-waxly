import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Removed retired CLIP packages (@huggingface/transformers, onnxruntime-node).
  serverExternalPackages: ["better-sqlite3"],
  logging: {
    browserToTerminal: "error",
  },
};

export default nextConfig;
