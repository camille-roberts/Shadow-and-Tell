import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// /api requests go to the local Claude server on port 3001.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": "http://localhost:3001", "/settings": "http://localhost:3001" } },
});
