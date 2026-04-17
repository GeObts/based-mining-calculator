import { fileURLToPath, URL } from "url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import environment from "vite-plugin-environment";

const ii_url =
  process.env.DFX_NETWORK === "local"
    ? `http://rdmx6-jaaaa-aaaaa-aaadq-cai.localhost:8081/`
    : `https://identity.internetcomputer.org/`;

process.env.II_URL = process.env.II_URL || ii_url;
process.env.STORAGE_GATEWAY_URL =
  process.env.STORAGE_GATEWAY_URL || "https://blob.caffeine.ai";

export default defineConfig({
  logLevel: "error",
  build: {
    emptyOutDir: true,
    sourcemap: false,
    minify: false,
  },
  define: {
    // The @caffeineai/core-infrastructure config.js reads process.env.CANISTER_ID_BACKEND
    // directly. Vite's vite-plugin-environment only exposes import.meta.env.CANISTER_*,
    // not process.env.*. We must explicitly define these so Vite replaces them at build time.
    "process.env.CANISTER_ID_BACKEND": JSON.stringify(
      process.env.CANISTER_ID_BACKEND || ""
    ),
    "process.env.DFX_NETWORK": JSON.stringify(
      process.env.DFX_NETWORK || "ic"
    ),
    "process.env.BASE_URL": JSON.stringify(
      process.env.BASE_URL || "/"
    ),
    "process.env.STORAGE_GATEWAY_URL": JSON.stringify(
      process.env.STORAGE_GATEWAY_URL || "https://blob.caffeine.ai"
    ),
    "process.env.II_URL": JSON.stringify(
      process.env.II_URL || "https://identity.internetcomputer.org/"
    ),
  },
  css: {
    postcss: "./postcss.config.js",
  },
  optimizeDeps: {
    esbuildOptions: {
      define: {
        global: "globalThis",
      },
    },
  },
  server: {
    proxy: {
      "/api": {
        target: "http://127.0.0.1:4943",
        changeOrigin: true,
      },
      "/proxy/pool": {
        target: "https://api.basedmining.xyz",
        changeOrigin: true,
        rewrite: () => "/api/pool/status",
        secure: true,
      },
      "/proxy/bitcoin": {
        target: "https://api.basedmining.xyz",
        changeOrigin: true,
        rewrite: () => "/api/bitcoin/status",
        secure: true,
      },
      "/proxy/price": {
        target: "https://mempool.space",
        changeOrigin: true,
        rewrite: () => "/api/v1/prices",
        secure: true,
      },
    },
  },
  plugins: [
    environment("all", { prefix: "CANISTER_" }),
    environment("all", { prefix: "DFX_" }),
    environment(["II_URL"]),
    environment(["STORAGE_GATEWAY_URL"]),
    react(),
  ],
  resolve: {
    alias: [
      {
        find: "declarations",
        replacement: fileURLToPath(new URL("../declarations", import.meta.url)),
      },
      {
        find: "@",
        replacement: fileURLToPath(new URL("./src", import.meta.url)),
      },
    ],
    dedupe: ["@dfinity/agent"]
  },
});
