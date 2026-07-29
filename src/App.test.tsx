import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Mock the external boundaries only (Google auth/Drive/Sheets + the sync
// engine). LocalStore/Outbox run against fake-indexeddb (see src/test/setup),
// so the routing/auth bootstrap in App is exercised for real. The auth and sync
// entry points are shared vi.fn()s so each test can reconfigure them (which
// account, whether rebuild fails) and assert on how enterApp orchestrates them.
// Every field's implementation MUST be (re)set in beforeEach: singletonsCache in
// App persists across tests, so createSync/createAuth run once, and clearAllMocks
// only clears call history — not implementations.
const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  signInSilently: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
  ensurePeriodo: vi.fn(),
  rebuildForLogin: vi.fn(),
  pushPending: vi.fn(),
  refresh: vi.fn(),
  rebuildFromSheet: vi.fn(),
}));

vi.mock("@/google/auth", () => ({
  createAuth: () => ({
    getUser: mocks.getUser,
    signInSilently: mocks.signInSilently,
    signIn: mocks.signIn,
    signOut: mocks.signOut,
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
    pushPending: mocks.pushPending,
    refresh: mocks.refresh,
    ensurePeriodo: mocks.ensurePeriodo,
    rebuildForLogin: mocks.rebuildForLogin,
    rebuildFromSheet: mocks.rebuildFromSheet,
  }),
}));

const SIGNED_IN_KEY = "dogwalks:signed_in";
const OWNER_ID_KEY = "dogwalks:owner_id";
const SIGN_IN_BUTTON = "Iniciar sesión con Google";

async function loadApp() {
  // Import after mocks are registered so App picks up the fakes.
  return (await import("@/App")).default;
}

beforeEach(() => {
  localStorage.clear();
  mocks.getUser.mockResolvedValue({ id: "google-subject-1" });
  mocks.signInSilently.mockResolvedValue(true);
  mocks.signIn.mockResolvedValue(undefined);
  mocks.signOut.mockReturnValue(undefined);
  mocks.ensurePeriodo.mockResolvedValue({ folderId: "folder-1" });
  mocks.rebuildForLogin.mockResolvedValue({ folderId: "folder-1" });
  mocks.pushPending.mockResolvedValue(undefined);
  mocks.refresh.mockResolvedValue(undefined);
  mocks.rebuildFromSheet.mockResolvedValue(undefined);
});

afterEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

describe("App deep-link routing after silent re-auth", () => {
  it("keeps a deep route (/balance) instead of bouncing to home", async () => {
    localStorage.setItem(SIGNED_IN_KEY, "1");
    window.history.pushState({}, "", "/balance");
    const App = await loadApp();

    render(<App />);

    expect(
      await screen.findByRole("heading", { name: "Balance", level: 1 }),
    ).toBeInTheDocument();
  });
});

describe("App interactive login rebuilds cache per account", () => {
  it("login interactivo con misma cuenta llama rebuildForLogin({push:true})", async () => {
    localStorage.setItem(OWNER_ID_KEY, "user-1");
    mocks.getUser.mockResolvedValue({ id: "user-1" });
    window.history.pushState({}, "", "/");
    const App = await loadApp();

    render(<App />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: SIGN_IN_BUTTON }));

    await waitFor(() => expect(mocks.rebuildForLogin).toHaveBeenCalledWith({ push: true }));
  });

  it("login interactivo con otra cuenta llama rebuildForLogin({push:false}) y guarda el nuevo owner_id", async () => {
    localStorage.setItem(OWNER_ID_KEY, "user-1");
    mocks.getUser.mockResolvedValue({ id: "user-2" });
    window.history.pushState({}, "", "/");
    const App = await loadApp();

    render(<App />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: SIGN_IN_BUTTON }));

    await waitFor(() => expect(mocks.rebuildForLogin).toHaveBeenCalledWith({ push: false }));
    await waitFor(() => expect(localStorage.getItem(OWNER_ID_KEY)).toBe("user-2"));
  });

  it("re-auth silenciosa NO dispara rebuild (usa ensurePeriodo)", async () => {
    localStorage.setItem(SIGNED_IN_KEY, "1");
    mocks.signInSilently.mockResolvedValue(true);
    window.history.pushState({}, "", "/");
    const App = await loadApp();

    render(<App />);

    await waitFor(() => expect(mocks.ensurePeriodo).toHaveBeenCalled());
    expect(mocks.rebuildForLogin).not.toHaveBeenCalled();
  });

  it("no actualiza owner_id si el rebuild falla", async () => {
    localStorage.setItem(OWNER_ID_KEY, "user-1");
    mocks.getUser.mockResolvedValue({ id: "user-2" });
    mocks.rebuildForLogin.mockRejectedValue(new Error("boom"));
    window.history.pushState({}, "", "/");
    const App = await loadApp();

    render(<App />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: SIGN_IN_BUTTON }));

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(localStorage.getItem(OWNER_ID_KEY)).toBe("user-1");
  });
});
