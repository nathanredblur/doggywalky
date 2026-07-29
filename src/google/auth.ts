// ── Public interface ──────────────────────────────────────────────────────────

export interface RequestTokenOpts {
  silent?: boolean;
  // Force Google's account chooser instead of silently reusing the last account.
  // Used to recover from a wrong-account sign-in (e.g. an account that can read
  // but not write the DogWalks spreadsheet).
  selectAccount?: boolean;
}

export interface TokenClient {
  requestToken(opts?: RequestTokenOpts): Promise<{ accessToken: string; expiresAt: number }>;
}

export interface GoogleUser {
  id: string;
  email?: string;
  name?: string;
}

export interface Auth {
  getToken(): Promise<string>;
  getUser(): Promise<GoogleUser>;
  signIn(opts?: { selectAccount?: boolean }): Promise<void>;
  signInSilently(): Promise<boolean>;
  signOut(): void;
  onExpiry(cb: () => void): void;
}

// Safety margin: treat token as expired 60s before its actual expiry.
const SAFETY_MARGIN_MS = 60_000;

// Persists the access token so a page reload (or PWA relaunch) within the
// token's ~1h lifetime reuses it instead of hitting Google — no consent popup.
export interface TokenStore {
  load(): { accessToken: string; expiresAt: number } | null;
  save(accessToken: string, expiresAt: number): void;
  clear(): void;
}

const LS_TOKEN_KEY = "dogwalks:auth_token";
const GOOGLE_USERINFO_ENDPOINT = "https://www.googleapis.com/oauth2/v3/userinfo";

// localStorage-backed token store. The access token is a short-lived (~1h)
// bearer credential; storing it trades a small XSS exposure for not having to
// re-authenticate on every reload (there is no refresh token in a browser-only
// OAuth flow, so this is the only way to persist a session client-side).
export function localStorageTokenStore(): TokenStore {
  return {
    load() {
      try {
        const raw = localStorage.getItem(LS_TOKEN_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as { accessToken?: unknown; expiresAt?: unknown };
        if (typeof parsed.accessToken !== "string" || typeof parsed.expiresAt !== "number") {
          return null;
        }
        return { accessToken: parsed.accessToken, expiresAt: parsed.expiresAt };
      } catch {
        return null;
      }
    },
    save(accessToken, expiresAt) {
      localStorage.setItem(LS_TOKEN_KEY, JSON.stringify({ accessToken, expiresAt }));
    },
    clear() {
      localStorage.removeItem(LS_TOKEN_KEY);
    },
  };
}

// Rejects if the wrapped promise does not settle within ms milliseconds.
async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

// ── createAuth ────────────────────────────────────────────────────────────────

export function createAuth(
  tokenClient: TokenClient,
  now: () => number = () => Date.now(),
  silentTimeoutMs = 9000,
  store?: TokenStore,
): Auth {
  // Seed from the persisted token so a reload within its lifetime never touches
  // Google. An expired persisted token is loaded too but isValid() rejects it.
  const persisted = store?.load() ?? null;
  let cachedToken: string | null = persisted?.accessToken ?? null;
  let cachedExpiresAt: number | null = persisted?.expiresAt ?? null;
  let expiryCallback: (() => void) | null = null;

  function isValid(): boolean {
    if (cachedToken === null || cachedExpiresAt === null) return false;
    return now() < cachedExpiresAt - SAFETY_MARGIN_MS;
  }

  function clearCache(): void {
    cachedToken = null;
    cachedExpiresAt = null;
    store?.clear();
  }

  async function fetchAndCache(opts?: RequestTokenOpts): Promise<string> {
    const result = await tokenClient.requestToken(opts);
    cachedToken = result.accessToken;
    cachedExpiresAt = result.expiresAt;
    store?.save(result.accessToken, result.expiresAt);
    return cachedToken;
  }

  return {
    async getToken(): Promise<string> {
      if (!isValid()) {
        // Fire expiry callback only when we had a cached token that is now stale.
        if (cachedToken !== null) {
          expiryCallback?.();
        }
        return fetchAndCache();
      }
      return cachedToken!;
    },

    async getUser(): Promise<GoogleUser> {
      const token = await this.getToken();
      const response = await fetch(GOOGLE_USERINFO_ENDPOINT, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        throw new Error(`Google userinfo request failed with HTTP ${response.status}`);
      }

      const user = (await response.json()) as {
        sub?: unknown;
        email?: unknown;
        name?: unknown;
      };
      if (typeof user.sub !== "string" || user.sub.length === 0) {
        throw new Error("Google userinfo response did not include a stable user id");
      }

      return {
        id: user.sub,
        ...(typeof user.email === "string" ? { email: user.email } : {}),
        ...(typeof user.name === "string" ? { name: user.name } : {}),
      };
    },

    async signIn(opts?: { selectAccount?: boolean }): Promise<void> {
      await fetchAndCache(opts?.selectAccount === true ? { selectAccount: true } : undefined);
    },

    // Re-acquire a token without any consent UI. A still-valid persisted token
    // short-circuits with no network call (the common reload/relaunch case).
    // Otherwise ask GIS silently: succeeds only when the user still has an
    // active Google session with prior consent. Never throws. A timeout guards
    // against a GIS request that never settles, so the caller always gets an
    // answer and can fall back to the login UI.
    async signInSilently(): Promise<boolean> {
      if (isValid()) return true;
      try {
        await withTimeout(fetchAndCache({ silent: true }), silentTimeoutMs);
        return true;
      } catch {
        clearCache();
        return false;
      }
    },

    signOut(): void {
      clearCache();
    },

    onExpiry(cb: () => void): void {
      expiryCallback = cb;
    },
  };
}

// ── Real GIS adapter (thin, not unit-tested) ──────────────────────────────────

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient(config: {
            client_id: string;
            scope: string;
            callback: (resp: { access_token: string; expires_in: number; error?: string }) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }): { requestAccessToken(overrideConfig?: { prompt?: string }): void };
        };
      };
    };
  }
}

// Poll until the GIS SDK global is available (the script loads `async`), so a
// fast click right after page load doesn't race the script download.
export function waitForGis(timeoutMs = 10_000, intervalMs = 50): Promise<void> {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    function check() {
      if (window.google?.accounts?.oauth2) {
        resolve();
        return;
      }
      if (Date.now() - start >= timeoutMs) {
        reject(
          new Error(
            "No se pudo cargar Google Identity Services. Verifica tu conexión a internet.",
          ),
        );
        return;
      }
      setTimeout(check, intervalMs);
    }
    check();
  });
}

export function gisTokenClient(clientId: string, scopes: string): TokenClient {
  return {
    async requestToken(opts?: RequestTokenOpts): Promise<{ accessToken: string; expiresAt: number }> {
      if (!clientId) {
        throw new Error(
          "Falta VITE_GOOGLE_CLIENT_ID. Crea/edita el archivo .env y reinicia el servidor (pnpm dev).",
        );
      }
      await waitForGis();
      return new Promise((resolve, reject) => {
        const oauth2 = window.google?.accounts?.oauth2;
        if (!oauth2) {
          reject(new Error("Google Identity Services SDK not loaded"));
          return;
        }
        const client = oauth2.initTokenClient({
          client_id: clientId,
          scope: scopes,
          callback(resp) {
            if (resp.error) {
              reject(new Error(`GIS error: ${resp.error}`));
              return;
            }
            resolve({
              accessToken: resp.access_token,
              expiresAt: Date.now() + resp.expires_in * 1000,
            });
          },
          // Non-OAuth failures (popup blocked, or a silent prompt:"" request
          // with no active session) surface here — reject so the caller can
          // fall back instead of the promise hanging forever.
          error_callback(err) {
            reject(new Error(`GIS error: ${err?.type ?? "unknown"}`));
          },
        });
        // prompt:"none" runs the check with no visible UI: GIS returns a token
        // only when the user already has an active session with granted consent,
        // else it errors (caught upstream to fall back to the login screen).
        // This avoids the consent popup flashing on every page reload.
        if (opts?.silent === true) client.requestAccessToken({ prompt: "none" });
        else if (opts?.selectAccount === true) {
          client.requestAccessToken({ prompt: "select_account" });
        } else client.requestAccessToken();
      });
    },
  };
}
