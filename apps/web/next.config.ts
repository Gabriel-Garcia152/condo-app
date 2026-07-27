import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  transpilePackages: ["@condo-app/shared-types"],
  poweredByHeader: false,
};

export default nextConfig;
