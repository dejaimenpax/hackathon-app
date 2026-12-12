import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5174,
    strictPort: true,
    proxy: { "/api": { target: "http://localhost:8788", changeOrigin: true } },
  },
  preview: { port: 5174 },
  build: { chunkSizeWarningLimit: 800 },
});
