import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["maplibre-gl"],
  eslint: {
    ignoreDuringBuilds: false,
  },
};

export default nextConfig;
