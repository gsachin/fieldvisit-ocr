import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: "standalone",
  devIndicators: false,
  allowedDevOrigins: ["127.0.0.1"],
  async redirects() {
    return [
      // MW-06/DEC-02: canonical Materials route under Inventory. permanent:
      // true emits 308 and Next preserves the query string on redirect.
      {
        source: "/admin/materials",
        destination: "/inventory/materials",
        permanent: true,
      },
      {
        source: "/admin/materials/:path*",
        destination: "/inventory/materials/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
