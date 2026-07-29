// Test stub for the `virtual:pwa-register/react` module, which only exists when
// vite-plugin-pwa runs. Aliased in vitest.config.ts. Reports no pending update
// so UpdatePrompt renders nothing by default; tests that need the banner mock
// this module explicitly.
type State = readonly [boolean, (value: boolean) => void];

export function useRegisterSW(): {
  needRefresh: State;
  offlineReady: State;
  updateServiceWorker: (reloadPage?: boolean) => Promise<void>;
} {
  return {
    needRefresh: [false, () => {}],
    offlineReady: [false, () => {}],
    updateServiceWorker: async () => {},
  };
}
