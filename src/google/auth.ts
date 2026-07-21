// ── Public interface ──────────────────────────────────────────────────────────

export interface TokenClient {
  requestToken(): Promise<{ accessToken: string; expiresAt: number }>;
}

export interface Auth {
  getToken(): Promise<string>;
  signIn(): Promise<void>;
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

  async function fetchAndCache(): Promise<string> {
    const result = await tokenClient.requestToken();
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
          }): { requestAccessToken(): void };
        };
      };
    };
  }
}

export function gisTokenClient(clientId: string, scopes: string): TokenClient {
  return {
    requestToken(): Promise<{ accessToken: string; expiresAt: number }> {
      return new Promise((resolve, reject) => {
        if (!window.google?.accounts.oauth2) {
          reject(new Error("Google Identity Services SDK not loaded"));
          return;
        }
        const client = window.google.accounts.oauth2.initTokenClient({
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
        client.requestAccessToken();
      });
    },
  };
}
