/// <reference types="vite-plugin-pwa/react" />

// Injected at build/test time via Vite `define` (see vite.config.ts and
// vitest.config.ts). Holds the version string from package.json.
declare const __APP_VERSION__: string;
