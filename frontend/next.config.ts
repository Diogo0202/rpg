import path from "node:path";
import type { NextConfig } from "next";
import { securityHeaders } from "./lib/security-headers.ts";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  headers: async () => [{ source: "/:path*", headers: securityHeaders() }],
  // Só no `next dev`: o Spotify recusa "localhost" no retorno, então o teste local abre por 127.0.0.1.
  allowedDevOrigins: ["127.0.0.1"],
  // O motor de dados 3D vive em ../shared/dice3d e é usado também pelo app mobile.
  turbopack: { root: path.join(import.meta.dirname, "..") },
};

export default nextConfig;
