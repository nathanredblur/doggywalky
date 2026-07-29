import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { TokenClient, TokenStore } from "@/google/auth";
import { createAuth, waitForGis, localStorageTokenStore } from "@/google/auth";

// In-memory TokenStore for testing persistence without touching localStorage.
function makeMemoryStore(seed?: { accessToken: string; expiresAt: number }): {
  store: TokenStore;
  saved: () => { accessToken: string; expiresAt: number } | null;
} {
  let value = seed ?? null;
  return {
    store: {
      load: () => value,
      save: (accessToken, expiresAt) => {
        value = { accessToken, expiresAt };
      },
      clear: () => {
        value = null;
      },
    },
    saved: () => value,
  };
}

// ── waitForGis ────────────────────────────────────────────────────────────────

describe("waitForGis", () => {
  afterEach(() => {
    delete (window as unknown as { google?: unknown }).google;
    vi.useRealTimers();
  });

  it("resolves immediately when the SDK is already present", async () => {
    (window as unknown as { google?: unknown }).google = { accounts: { oauth2: {} } };
    await expect(waitForGis(1000, 50)).resolves.toBeUndefined();
  });

  it("resolves once the SDK appears later", async () => {
    vi.useFakeTimers();
    const p = waitForGis(1000, 50);
    (window as unknown as { google?: unknown }).google = { accounts: { oauth2: {} } };
    await vi.advanceTimersByTimeAsync(60);
    await expect(p).resolves.toBeUndefined();
  });

  it("rejects on timeout when the SDK never loads", async () => {
    vi.useFakeTimers();
    const p = waitForGis(200, 50);
    const assertion = expect(p).rejects.toThrow(/Google Identity Services/);
    await vi.advanceTimersByTimeAsync(300);
    await assertion;
  });
});

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeTokenClient(token: string, ttlMs: number, now: () => number): TokenClient {
  return {
    requestToken: async () => ({
      accessToken: token,
      expiresAt: now() + ttlMs,
    }),
  };
}

// A TokenClient that records the opts each call receives, and can be told to
// reject when invoked in silent mode (simulating no active Google session).
function makeRecordingClient(
  token: string,
  ttlMs: number,
  now: () => number,
  rejectOnSilent = false,
): { client: TokenClient; calls: Array<{ silent?: boolean; selectAccount?: boolean } | undefined> } {
  const calls: Array<{ silent?: boolean; selectAccount?: boolean } | undefined> = [];
  const client: TokenClient = {
    requestToken: async (opts) => {
      calls.push(opts);
      if (rejectOnSilent && opts?.silent === true) {
        throw new Error("no active session");
      }
      return { accessToken: token, expiresAt: now() + ttlMs };
    },
  };
  return { client, calls };
}

// ── getToken caches while valid ───────────────────────────────────────────────

describe("createAuth — getToken", () => {
  it("calls requestToken on first invocation", async () => {
    let t = 1_000_000;
    const now = () => t;
    const client = makeTokenClient("tok1", 3600_000, now);
    const spy = vi.spyOn(client, "requestToken");
    const auth = createAuth(client, now);

    const token = await auth.getToken();
    expect(token).toBe("tok1");
    expect(spy).toHaveBeenCalledOnce();
  });

  it("returns cached token on second call within validity window", async () => {
    let t = 1_000_000;
    const now = () => t;
    const client = makeTokenClient("tok2", 3600_000, now);
    const spy = vi.spyOn(client, "requestToken");
    const auth = createAuth(client, now);

    await auth.getToken();
    await auth.getToken();

    expect(spy).toHaveBeenCalledOnce();
  });

  it("re-requests token after expiry", async () => {
    let t = 1_000_000;
    const now = () => t;
    const client = makeTokenClient("tok3", 5_000, now);
    const spy = vi.spyOn(client, "requestToken");
    const auth = createAuth(client, now);

    await auth.getToken();

    // Advance past expiry (5s TTL + 60s safety margin + 1ms)
    t += 65_001;
    await auth.getToken();

    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("does NOT re-request if token is within safety margin", async () => {
    let t = 1_000_000;
    const now = () => t;
    // TTL of 65s — token will expire, but safety margin is 60s so it's still considered valid at t+4_999
    const client = makeTokenClient("tok4", 65_000, now);
    const spy = vi.spyOn(client, "requestToken");
    const auth = createAuth(client, now);

    await auth.getToken();

    // Advance 4s — token has 61s left, still above 60s safety margin
    t += 4_000;
    await auth.getToken();

    expect(spy).toHaveBeenCalledOnce();
  });

  it("re-requests when token has exactly expired (within safety margin)", async () => {
    let t = 1_000_000;
    const now = () => t;
    // Very short TTL: token expires in 30s, less than 60s safety margin
    const client = makeTokenClient("tok5", 30_000, now);
    const spy = vi.spyOn(client, "requestToken");
    const auth = createAuth(client, now);

    await auth.getToken();

    // Advance 1ms — token has 29.999s left, but that's < 60s safety → stale
    t += 1;
    await auth.getToken();

    expect(spy).toHaveBeenCalledTimes(2);
  });
});

// ── signIn forces a fresh token request ──────────────────────────────────────

describe("createAuth — signIn", () => {
  it("calls requestToken and caches the token", async () => {
    let t = 1_000_000;
    const now = () => t;
    const client = makeTokenClient("tok-sign-in", 3600_000, now);
    const spy = vi.spyOn(client, "requestToken");
    const auth = createAuth(client, now);

    await auth.signIn();

    expect(spy).toHaveBeenCalledOnce();
    // Subsequent getToken should use the cache (no second request)
    await auth.getToken();
    expect(spy).toHaveBeenCalledOnce();
  });

  it("forces a new token even when a valid token is cached", async () => {
    let t = 1_000_000;
    const now = () => t;
    const client = makeTokenClient("tok-force", 3600_000, now);
    const spy = vi.spyOn(client, "requestToken");
    const auth = createAuth(client, now);

    await auth.getToken();
    await auth.signIn();

    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("forwards selectAccount to requestToken to force the account chooser", async () => {
    let t = 1_000_000;
    const now = () => t;
    const { client, calls } = makeRecordingClient("tok-switch", 3600_000, now);
    const auth = createAuth(client, now);

    await auth.signIn({ selectAccount: true });

    expect(calls).toEqual([{ selectAccount: true }]);
  });

  it("passes no opts for a plain signIn", async () => {
    let t = 1_000_000;
    const now = () => t;
    const { client, calls } = makeRecordingClient("tok-plain", 3600_000, now);
    const auth = createAuth(client, now);

    await auth.signIn();

    expect(calls).toEqual([undefined]);
  });
});

// ── signInSilently re-acquires token with no consent UI ──────────────────────

describe("createAuth — signInSilently", () => {
  it("returns true and caches the token on success", async () => {
    let t = 1_000_000;
    const now = () => t;
    const { client, calls } = makeRecordingClient("tok-silent", 3600_000, now);
    const auth = createAuth(client, now);

    const ok = await auth.signInSilently();

    expect(ok).toBe(true);
    expect(calls).toEqual([{ silent: true }]);
    // Subsequent getToken uses the cache — no extra request.
    const token = await auth.getToken();
    expect(token).toBe("tok-silent");
    expect(calls).toHaveLength(1);
  });

  it("returns false on rejection, caches nothing, and does not fire expiry", async () => {
    let t = 1_000_000;
    const now = () => t;
    const { client, calls } = makeRecordingClient("tok-x", 3600_000, now, true);
    const auth = createAuth(client, now);
    const onExpiry = vi.fn();
    auth.onExpiry(onExpiry);

    const ok = await auth.signInSilently();

    expect(ok).toBe(false);
    expect(onExpiry).not.toHaveBeenCalled();

    // No cached token → next getToken does a fresh interactive fetch.
    const token = await auth.getToken();
    expect(token).toBe("tok-x");
    expect(calls).toEqual([{ silent: true }, undefined]);
  });

  it("returns false when the silent request never settles (timeout)", async () => {
    vi.useFakeTimers();
    try {
      // requestToken returns a promise that never resolves nor rejects.
      const client: TokenClient = { requestToken: () => new Promise<never>(() => {}) };
      const auth = createAuth(client, () => 1_000_000, 8000);
      const onExpiry = vi.fn();
      auth.onExpiry(onExpiry);

      const pending = auth.signInSilently();
      await vi.advanceTimersByTimeAsync(8000);

      expect(await pending).toBe(false);
      expect(onExpiry).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("normal signIn path calls requestToken without silent opts", async () => {
    let t = 1_000_000;
    const now = () => t;
    const { client, calls } = makeRecordingClient("tok-normal", 3600_000, now);
    const auth = createAuth(client, now);

    await auth.signIn();

    expect(calls).toEqual([undefined]);
  });
});

// ── signOut clears cached token ───────────────────────────────────────────────

describe("createAuth — signOut", () => {
  it("clears the cache so getToken requests a fresh token", async () => {
    let t = 1_000_000;
    const now = () => t;
    const client = makeTokenClient("tok-out", 3600_000, now);
    const spy = vi.spyOn(client, "requestToken");
    const auth = createAuth(client, now);

    await auth.getToken();
    auth.signOut();
    await auth.getToken();

    expect(spy).toHaveBeenCalledTimes(2);
  });
});

// ── onExpiry callback fires when token is found expired ──────────────────────

describe("createAuth — onExpiry", () => {
  it("fires the callback when getToken detects an expired cached token", async () => {
    let t = 1_000_000;
    const now = () => t;
    const client = makeTokenClient("tok-expiry", 30_000, now);
    const auth = createAuth(client, now);
    const onExpiry = vi.fn();

    auth.onExpiry(onExpiry);
    await auth.getToken(); // caches token, not yet expired

    // Advance past both TTL and safety margin
    t += 100_000;
    await auth.getToken(); // detects expiry → should fire callback before re-requesting

    expect(onExpiry).toHaveBeenCalledOnce();
  });

  it("does not fire when token is still valid", async () => {
    let t = 1_000_000;
    const now = () => t;
    const client = makeTokenClient("tok-nofire", 3600_000, now);
    const auth = createAuth(client, now);
    const onExpiry = vi.fn();

    auth.onExpiry(onExpiry);
    await auth.getToken();
    t += 100;
    await auth.getToken();

    expect(onExpiry).not.toHaveBeenCalled();
  });

  it("does not fire when no token cached yet (first call)", async () => {
    let t = 1_000_000;
    const now = () => t;
    const client = makeTokenClient("tok-first", 3600_000, now);
    const auth = createAuth(client, now);
    const onExpiry = vi.fn();

    auth.onExpiry(onExpiry);
    await auth.getToken();

    expect(onExpiry).not.toHaveBeenCalled();
  });

  it("replaces previous callback when called twice", async () => {
    let t = 1_000_000;
    const now = () => t;
    const client = makeTokenClient("tok-replace", 30_000, now);
    const auth = createAuth(client, now);
    const first = vi.fn();
    const second = vi.fn();

    auth.onExpiry(first);
    auth.onExpiry(second);

    await auth.getToken();
    t += 100_000;
    await auth.getToken();

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
  });
});

// ── Multiple independent auth instances don't share state ────────────────────

describe("createAuth — isolation", () => {
  it("two instances maintain independent caches", async () => {
    let t = 1_000_000;
    const now = () => t;

    const clientA = makeTokenClient("tokA", 3600_000, now);
    const clientB = makeTokenClient("tokB", 3600_000, now);
    const spyA = vi.spyOn(clientA, "requestToken");
    const spyB = vi.spyOn(clientB, "requestToken");

    const authA = createAuth(clientA, now);
    const authB = createAuth(clientB, now);

    await authA.getToken();
    authA.signOut();

    await authA.getToken(); // re-requests for A
    await authB.getToken(); // first request for B

    expect(spyA).toHaveBeenCalledTimes(2);
    expect(spyB).toHaveBeenCalledOnce();
  });
});

// ── beforeEach guard for test isolation ──────────────────────────────────────

describe("createAuth — no shared state between tests", () => {
  let callCount = 0;

  beforeEach(() => {
    callCount = 0;
  });

  it("fresh instance each time", async () => {
    const fixedNow = 1_000_000;
    const now = () => fixedNow;
    const client: TokenClient = {
      requestToken: async () => {
        callCount++;
        return { accessToken: "t", expiresAt: fixedNow + 3600_000 };
      },
    };
    const auth = createAuth(client, now);
    await auth.getToken();
    expect(callCount).toBe(1);
  });
});

// ── Token persistence via TokenStore ────────────────────────────────────────

describe("createAuth — token persistence", () => {
  it("signInSilently reuses a valid persisted token without calling GIS", async () => {
    const fixedNow = 1_000_000;
    const now = () => fixedNow;
    const { store } = makeMemoryStore({ accessToken: "persisted", expiresAt: fixedNow + 3600_000 });
    const { client, calls } = makeRecordingClient("fresh", 3600_000, now);
    const auth = createAuth(client, now, 9000, store);

    expect(await auth.signInSilently()).toBe(true);
    expect(calls).toHaveLength(0);
    expect(await auth.getToken()).toBe("persisted");
  });

  it("falls back to a silent GIS request when the persisted token is expired", async () => {
    const fixedNow = 5_000_000;
    const now = () => fixedNow;
    // expiresAt in the past → isValid() false → must ask GIS.
    const { store } = makeMemoryStore({ accessToken: "old", expiresAt: 1_000 });
    const { client, calls } = makeRecordingClient("renewed", 3600_000, now);
    const auth = createAuth(client, now, 9000, store);

    expect(await auth.signInSilently()).toBe(true);
    expect(calls).toEqual([{ silent: true }]);
    expect(await auth.getToken()).toBe("renewed");
  });

  it("persists tokens it fetches and clears them on signOut", async () => {
    const fixedNow = 2_000_000;
    const now = () => fixedNow;
    const { store, saved } = makeMemoryStore();
    const { client } = makeRecordingClient("tok", 3600_000, now);
    const auth = createAuth(client, now, 9000, store);

    await auth.signIn();
    expect(saved()?.accessToken).toBe("tok");

    auth.signOut();
    expect(saved()).toBeNull();
  });

  it("localStorageTokenStore round-trips through localStorage", () => {
    localStorage.clear();
    const store = localStorageTokenStore();
    expect(store.load()).toBeNull();

    store.save("abc", 123);
    expect(store.load()).toEqual({ accessToken: "abc", expiresAt: 123 });

    store.clear();
    expect(store.load()).toBeNull();
  });
});
