import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  transpilePackages: ["@condo-app/shared-types"],
};

export default nextConfig;
