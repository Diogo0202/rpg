import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  test: {
    // JSDOM workers and Workbox minification compete for CPU and memory on Windows.
    maxWorkers: 4,
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
  },
  resolve: {
    // Telas de ../frontend usam o mesmo React do app, como no build de produção.
    dedupe: ["react", "react-dom"],
    alias: { "@": path.resolve(__dirname, "./src"), "@dice3d": path.resolve(__dirname, "../shared/dice3d") },
  },
});

