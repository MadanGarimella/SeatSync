import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      "/auth": "http://localhost:8000",
      "/venues": "http://localhost:8000",
      "/events": "http://localhost:8000",
      "/bookings": "http://localhost:8000",
      "/ai": "http://localhost:8000",
      "/health": "http://localhost:8000",
    },
  },
});
