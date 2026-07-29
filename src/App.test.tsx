import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Mock the external boundaries only (Google auth/Drive/Sheets + the sync
// engine). LocalStore/Outbox run against fake-indexeddb (see src/test/setup),
// so the routing/auth bootstrap in App is exercised for real.
vi.mock("@/google/auth", () => ({
  createAuth: () => ({
    getUser: async () => ({ id: "google-subject-1" }),
    signInSilently: async () => true,
    signIn: async () => {},
    signOut: () => {},
  }),
  gisTokenClient: () => ({}),
  localStorageTokenStore: () => ({ load: () => null, save: () => {}, clear: () => {} }),
}));

vi.mock("@/google/driveShare", () => ({
  makeDriveShare: () => ({
    ensureFolder: async () => "folder-1",
    upsertClientSnapshot: async () => {},
    getShareLink: async () => "https://drive.example/link",
  }),
}));

vi.mock("@/google/sheetsClient", () => ({
  makeSheet: () => ({}),
}));

vi.mock("@/sync/sync", () => ({
  createSync: () => ({
    pushPending: async () => {},
    refresh: async () => {},
    ensurePeriodo: async () => ({ folderId: "folder-1" }),
    rebuildFromSheet: async () => {},
  }),
}));

const SIGNED_IN_KEY = "dogwalks:signed_in";

async function loadApp() {
  // Import after mocks are registered so App picks up the fakes.
  return (await import("@/App")).default;
}

beforeEach(() => {
  localStorage.setItem(SIGNED_IN_KEY, "1");
});

afterEach(() => {
  localStorage.clear();
});

describe("App deep-link routing after silent re-auth", () => {
  it("keeps a deep route (/balance) instead of bouncing to home", async () => {
    window.history.pushState({}, "", "/balance");
    const App = await loadApp();

    render(<App />);

    expect(
      await screen.findByRole("heading", { name: "Balance", level: 1 }),
    ).toBeInTheDocument();
  });
});
