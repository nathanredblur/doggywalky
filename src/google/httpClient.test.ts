import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { makeHttpClient } from "@/google/httpClient";

// ── Helpers ───────────────────────────────────────────────────────────────────

function fakeAuth(token = "fake-token") {
  return { getToken: async () => token };
}

function mockResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

// ── makeHttpClient ────────────────────────────────────────────────────────────

describe("makeHttpClient", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends GET with Authorization header", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue(mockResponse({ foo: "bar" }));

    const http = makeHttpClient(fakeAuth("tok-abc"));
    const result = await http.get<{ foo: string }>("https://example.com/api");

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, opts] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://example.com/api");
    expect(opts.method).toBe("GET");
    expect((opts.headers as Record<string, string>)["Authorization"]).toBe("Bearer tok-abc");
    expect(result).toEqual({ foo: "bar" });
  });

  it("sends POST with JSON body and Authorization header", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue(mockResponse({ id: "new-id" }));

    const http = makeHttpClient(fakeAuth("tok-post"));
    const result = await http.post<{ id: string }>("https://example.com/items", { name: "thing" });

    const [url, opts] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://example.com/items");
    expect(opts.method).toBe("POST");
    expect((opts.headers as Record<string, string>)["Authorization"]).toBe("Bearer tok-post");
    expect((opts.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
    expect(JSON.parse(opts.body as string)).toEqual({ name: "thing" });
    expect(result).toEqual({ id: "new-id" });
  });

  it("sends PUT with JSON body", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue(mockResponse({ updated: true }));

    const http = makeHttpClient(fakeAuth());
    await http.put("https://example.com/items/1", { val: 42 });

    const [url, opts] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://example.com/items/1");
    expect(opts.method).toBe("PUT");
    expect(JSON.parse(opts.body as string)).toEqual({ val: 42 });
  });

  it("sends PATCH with raw string body for media upload", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue(mockResponse({ id: "patched" }));

    const http = makeHttpClient(fakeAuth());
    await http.patch<{ id: string }>("https://example.com/upload", '{"hello":"world"}', "application/json");

    const [url, opts] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://example.com/upload");
    expect(opts.method).toBe("PATCH");
    expect((opts.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
    expect(opts.body).toBe('{"hello":"world"}');
  });

  it("sends POST with raw string body and custom Content-Type (postRaw)", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue(mockResponse({ id: "uploaded" }));

    const http = makeHttpClient(fakeAuth("tok-raw"));
    await http.postRaw<{ id: string }>(
      "https://example.com/upload?uploadType=multipart",
      "--boundary\r\nmedia\r\n--boundary--",
      "multipart/related; boundary=boundary",
    );

    const [url, opts] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://example.com/upload?uploadType=multipart");
    expect(opts.method).toBe("POST");
    expect((opts.headers as Record<string, string>)["Authorization"]).toBe("Bearer tok-raw");
    expect((opts.headers as Record<string, string>)["Content-Type"]).toBe(
      "multipart/related; boundary=boundary",
    );
    expect(opts.body).toBe("--boundary\r\nmedia\r\n--boundary--");
  });

  it("throws with context on non-2xx response", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue(mockResponse({ error: { message: "Quota exceeded" } }, 429));

    const http = makeHttpClient(fakeAuth());
    await expect(http.get("https://example.com/api", "get items")).rejects.toThrow(
      /get items.*429/s,
    );
  });

  it("error message includes response body text", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue(mockResponse({ error: { message: "Not found" } }, 404));

    const http = makeHttpClient(fakeAuth());
    await expect(http.get("https://example.com/missing", "fetch resource")).rejects.toThrow(
      /Not found/,
    );
  });

  it("sends GET without operation label when not provided", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue(mockResponse({}, 500));

    const http = makeHttpClient(fakeAuth());
    await expect(http.get("https://example.com/err")).rejects.toThrow(/500/);
  });
});
