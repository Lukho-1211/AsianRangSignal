import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const yahooProxy = {
  "/api/yahoo": {
    target: "https://query1.finance.yahoo.com",
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/api\/yahoo/, ""),
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    },
  },
};

const mt5Proxy = {
  "/api/mt5": {
    target: "http://127.0.0.1:8765",
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/api\/mt5/, ""),
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      ...yahooProxy,
      ...mt5Proxy,
    },
  },
  preview: {
    proxy: {
      ...yahooProxy,
      ...mt5Proxy,
    },
  },
});