import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["maplibre-gl", "react-map-gl"],
  devIndicators: false,
  // Online, the web app and the API have different domains, and browsers would drop the session
  // cookie. With NEXT_PUBLIC_API_URL=/api, requests go through the web app instead.
  async rewrites() {
    const api = process.env.API_PROXY_URL?.replace(/\/$/, "");
    return api ? [{ source: "/api/:path*", destination: `${api}/:path*` }] : [];
  },
};

export default nextConfig;
