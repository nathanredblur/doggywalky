// ── Public interface ──────────────────────────────────────────────────────────

export interface TokenClient {
  requestToken(opts?: { silent?: boolean }): Promise<{ accessToken: string; expiresAt: number }>;
}

export interface Auth {
  getToken(): Promise<string>;
  signIn(): Promise<void>;
  signInSilently(): Promise<boolean>;
  signOut(): void;
  onExpiry(cb: () => void): void;
}

// Safety margin: treat token as expired 60s before its actual expiry.
const SAFETY_MARGIN_MS = 60_000;

// ── createAuth ────────────────────────────────────────────────────────────────

export function createAuth(
  tokenClient: TokenClient,
  now: () => number = () => Date.now(),
): Auth {
  let cachedToken: string | null = null;
  let cachedExpiresAt: number | null = null;
  let expiryCallback: (() => void) | null = null;

  function isValid(): boolean {
    if (cachedToken === null || cachedExpiresAt === null) return false;
    return now() < cachedExpiresAt - SAFETY_MARGIN_MS;
  }

  async function fetchAndCache(opts?: { silent?: boolean }): Promise<string> {
    const result = await tokenClient.requestToken(opts);
    cachedToken = result.accessToken;
    cachedExpiresAt = result.expiresAt;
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

    async signIn(): Promise<void> {
      await fetchAndCache();
    },

    // Re-acquire a token without any consent UI. Succeeds only when the user
    // still has an active Google session with prior consent. Never throws.
    async signInSilently(): Promise<boolean> {
      try {
        await fetchAndCache({ silent: true });
        return true;
      } catch {
        cachedToken = null;
        cachedExpiresAt = null;
        return false;
      }
    },

    signOut(): void {
      cachedToken = null;
      cachedExpiresAt = null;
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
    async requestToken(opts?: {
      silent?: boolean;
    }): Promise<{ accessToken: string; expiresAt: number }> {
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
        });
        // Empty prompt = no consent UI; GIS returns a token only when the user
        // already has an active session with granted consent, else it errors.
        if (opts?.silent === true) client.requestAccessToken({ prompt: "" });
        else client.requestAccessToken();
      });
    },
  };
}
