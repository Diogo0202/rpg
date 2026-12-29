import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // SÃ³ no `next dev`: o Spotify recusa "localhost" no retorno, entÃ£o o teste local abre por 127.0.0.1.
  allowedDevOrigins: ["127.0.0.1"],
  // O motor de dados 3D vive em ../shared/dice3d e é usado também pelo app mobile.
  turbopack: { root: path.join(import.meta.dirname, "..") },
};

export default nextConfig;
