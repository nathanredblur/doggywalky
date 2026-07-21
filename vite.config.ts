import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";

const GOOGLE_ORIGINS = [
  /^https:\/\/sheets\.googleapis\.com/,
  /^https:\/\/www\.googleapis\.com/,
  /^https:\/\/accounts\.google\.com/,
  /^https:\/\/oauth2\.googleapis\.com/,
];

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "DogWalks Tracker",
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
