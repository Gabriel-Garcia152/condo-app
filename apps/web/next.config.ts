import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  transpilePackages: ["@condo-app/shared-types"],
  poweredByHeader: false,
  async rewrites() {
    if (!process.env.API_URL) return [];
    return [
      {
        source: "/api/:path*",
        destination: `${process.env.API_URL}/:path*`,
      },
    ];
  },
};

export default nextConfig;
