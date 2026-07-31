import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  transpilePackages: ["@condo-app/shared-types"],
  poweredByHeader: false,
  async rewrites() {
    const apiUrl = (process.env.API_URL ?? "").replace(/\/+$/, "");
    if (!apiUrl) {
      console.warn(
        "[next.config] API_URL não definida — rewrites de /api/* desativados. Configure API_URL na Vercel ou em .env.local."
      );
      return [];
    }
    return [
      {
        source: "/api/:path*",
        destination: `${apiUrl}/:path*`,
      },
    ];
  },
};

export default nextConfig;
