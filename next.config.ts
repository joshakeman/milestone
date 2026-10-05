import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Photos are resized in the browser first; this leaves headroom.
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
