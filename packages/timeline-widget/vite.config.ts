import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  root: "src",
  base: "./",
  plugins: [react()],
  server: { port: 5176, strictPort: true },
  preview: { port: 5176, strictPort: true },
  optimizeDeps: { exclude: ["@matrix-widget-sdk/widget"] },
  build: { outDir: "../dist", emptyOutDir: true },
  test: { include: ["**/*.test.ts"] },
});
