import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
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
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "DogWalks Tracker",
        short_name: "DogWalks",
        description: "Registra paseos, clientes y cobros para paseadores de perros",
        display: "standalone",
        theme_color: "#2563eb",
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
        // Never cache or intercept Google API/auth requests
        navigateFallback: "/index.html",
        navigateFallbackDenylist: GOOGLE_ORIGINS,
        // Do not add any runtime caching for Google origins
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
