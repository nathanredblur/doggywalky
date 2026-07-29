import { defineConfig } from "vitest/config";
import { readFileSync } from "node:fs";
import path from "path";

const { version } = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf-8"),
) as { version: string };

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  test: {
    environment: "jsdom",
    setupFiles: ["src/test/setup.ts"],
    globals: true,
    env: {
      VITE_GOOGLE_API_KEY: "test-api-key",
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      // The PWA virtual module only exists under vite-plugin-pwa; stub it here.
      "virtual:pwa-register/react": path.resolve(__dirname, "./src/test/pwaRegisterStub.ts"),
    },
  },
});
