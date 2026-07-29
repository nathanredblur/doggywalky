import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { readFileSync } from "node:fs";
import path from "path";

const { version } = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf-8"),
) as { version: string };

const GOOGLE_ORIGINS = [
  /^https:\/\/sheets\.googleapis\.com/,
  /^https:\/\/www\.googleapis\.com/,
  /^https:\/\/accounts\.google\.com/,
  /^https:\/\/oauth2\.googleapis\.com/,
];

// https://vite.dev/config/
export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // "prompt": the new SW waits until the user opts in via the in-app
      // banner (see UpdatePrompt). We register it ourselves through
      // virtual:pwa-register/react, so disable the auto-injected script.
      registerType: "prompt",
      injectRegister: null,
      manifest: {
        name: "DogWalks",
        short_name: "DogWalks",
        description: "Registra paseos, clientes y cobros para paseadores de perros",
        display: "standalone",
        theme_color: "#ff385c",
        background_color: "#ffffff",
        start_url: "/",
        icons: [
          {
            src: "/icon-192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/icon-512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: "/icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        // Precache the app shell (JS/CSS/HTML assets)
        globPatterns: ["**/*.{js,css,html,ico,svg,woff2}"],
        // Serve index.html for all app navigations (SPA fallback)
        navigateFallback: "/index.html",
        // Prevent SW from rewriting Google OAuth navigations to /index.html
        navigateFallbackDenylist: GOOGLE_ORIGINS,
        // Explicit empty list — no runtime caching rules, so Google API fetch
        // requests pass through to the network unmodified
        runtimeCaching: [],
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
