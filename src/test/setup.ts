import "@testing-library/jest-dom/vitest";
import "fake-indexeddb/auto";

// jsdom does not implement matchMedia; Motion's useReducedMotion() relies on it.
// Default to "no preference" so animations mount normally (Motion no-ops layout
// in jsdom, so this stays deterministic and does not block unmount).
if (typeof window.matchMedia !== "function") {
  window.matchMedia = (query: string): MediaQueryList =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList;
}
