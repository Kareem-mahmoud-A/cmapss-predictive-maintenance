import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" keeps the static build working from any GitHub Pages subpath.
export default defineConfig({
  plugins: [react()],
  base: "./",
  build: { outDir: "dist", assetsDir: "assets" },
});
