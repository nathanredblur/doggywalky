// ── HttpClient ────────────────────────────────────────────────────────────────
// Thin fetch wrapper: adds Bearer auth header, parses JSON, throws with context
// on non-2xx. Browser-only (no Node-specific APIs).

export interface AuthLike {
  getToken(): Promise<string>;
}

export interface HttpClient {
  get<T>(url: string, operation?: string): Promise<T>;
  post<T>(url: string, body: unknown, operation?: string): Promise<T>;
  postRaw<T>(url: string, body: string, contentType: string, operation?: string): Promise<T>;
  put<T>(url: string, body: unknown, operation?: string): Promise<T>;
  patch<T>(url: string, body: string, contentType: string, operation?: string): Promise<T>;
}

export function makeHttpClient(auth: AuthLike): HttpClient {
  async function request<T>(
    url: string,
    method: string,
    body: BodyInit | null,
    extraHeaders: Record<string, string>,
    operation?: string,
  ): Promise<T> {
    const token = await auth.getToken();
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      ...extraHeaders,
    };

    const resp = await fetch(url, { method, headers, body });

    if (!resp.ok) {
      const text = await resp.text();
      const label = operation != null ? `${operation}: ` : "";
      throw new Error(
        `${label}HTTP ${resp.status} — ${url}\n${text}`,
      );
    }

    return resp.json() as Promise<T>;
  }

  return {
    get<T>(url: string, operation?: string): Promise<T> {
      return request<T>(url, "GET", null, {}, operation);
    },

    post<T>(url: string, body: unknown, operation?: string): Promise<T> {
      return request<T>(
        url,
        "POST",
        JSON.stringify(body),
        { "Content-Type": "application/json" },
        operation,
      );
    },

    postRaw<T>(url: string, body: string, contentType: string, operation?: string): Promise<T> {
      return request<T>(url, "POST", body, { "Content-Type": contentType }, operation);
    },

    put<T>(url: string, body: unknown, operation?: string): Promise<T> {
      return request<T>(
        url,
        "PUT",
        JSON.stringify(body),
        { "Content-Type": "application/json" },
        operation,
      );
    },

    patch<T>(url: string, body: string, contentType: string, operation?: string): Promise<T> {
      return request<T>(url, "PATCH", body, { "Content-Type": contentType }, operation);
    },
  };
}
