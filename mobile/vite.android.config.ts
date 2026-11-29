import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const resolve = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: resolve("./android-web/"),
  envDir: resolve("./"),
  publicDir: resolve("./public/"),
  resolve: {
    alias: { "@": resolve("./src/"), "@dice3d": resolve("../shared/dice3d/") },
    dedupe: ["react", "react-dom"],
  },
  plugins: [react(), tailwindcss()],
  define: { "import.meta.env.VITE_ANDROID_APK": "true" },
  build: { outDir: resolve("./dist/android/"), emptyOutDir: true },
});
