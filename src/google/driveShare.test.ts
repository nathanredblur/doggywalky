import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { makeDriveShare, type DriveShare } from "@/google/driveShare";
import { APP_FOLDER_NAME } from "@/config";

// ── Helpers ───────────────────────────────────────────────────────────────────

const FAKE_TOKEN = "fake-token";

function fakeAuth() {
  return { getToken: async () => FAKE_TOKEN };
}

function authHeader(): string {
  return `Bearer ${FAKE_TOKEN}`;
}

function okJson(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

function captureCall(
  fetchMock: ReturnType<typeof vi.fn>,
  callIndex = 0,
): { url: string; method: string; headers: Record<string, string>; body: unknown } {
  const [url, opts] = fetchMock.mock.calls[callIndex] as [string, RequestInit];
  const headers = opts.headers as Record<string, string>;
  let body: unknown = null;
  if (opts.body) {
    try {
      body = JSON.parse(opts.body as string);
    } catch {
      body = opts.body;
    }
  }
  return { url, method: opts.method ?? "GET", headers, body };
}

// ── ensureFolder (found) ──────────────────────────────────────────────────────

describe("makeDriveShare — ensureFolder (found)", () => {
  let drive: DriveShare;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    drive = makeDriveShare(fakeAuth());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("searches for the app folder and returns its id when found", async () => {
    fetchMock.mockResolvedValue(
      okJson({ files: [{ id: "folder-abc", name: APP_FOLDER_NAME }] }),
    );

    const folderId = await drive.ensureFolder();

    expect(fetchMock).toHaveBeenCalledOnce();
    const { url, method, headers } = captureCall(fetchMock);
    expect(method).toBe("GET");
    const decoded = decodeURIComponent(url);
    expect(decoded).toContain("https://www.googleapis.com/drive/v3/files");
    expect(decoded).toContain(APP_FOLDER_NAME);
    expect(decoded).toContain("application/vnd.google-apps.folder");
    expect(decoded).toContain("trashed=false");
    expect(headers["Authorization"]).toBe(authHeader());
    expect(folderId).toBe("folder-abc");
  });
});

// ── ensureFolder (not found → create) ────────────────────────────────────────

describe("makeDriveShare — ensureFolder (not found → create)", () => {
  let drive: DriveShare;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    drive = makeDriveShare(fakeAuth());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates the folder and returns its id when not found", async () => {
    fetchMock
      .mockResolvedValueOnce(okJson({ files: [] }))
      .mockResolvedValueOnce(okJson({ id: "new-folder-id", name: APP_FOLDER_NAME }));

    const folderId = await drive.ensureFolder();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(folderId).toBe("new-folder-id");

    const createCall = captureCall(fetchMock, 1);
    expect(createCall.method).toBe("POST");
    expect(createCall.url).toBe("https://www.googleapis.com/drive/v3/files");
    expect(createCall.body).toEqual({
      name: APP_FOLDER_NAME,
      mimeType: "application/vnd.google-apps.folder",
    });
  });
});

// ── upsertClientSnapshot — create path ───────────────────────────────────────

describe("makeDriveShare — upsertClientSnapshot (create)", () => {
  let drive: DriveShare;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    drive = makeDriveShare(fakeAuth());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates file with content via multipart upload and sets reader permission", async () => {
    // Call 1: search → not found
    // Call 2: multipart create (metadata + media) → returns { id }
    // Call 3: create permission
    fetchMock
      .mockResolvedValueOnce(okJson({ files: [] }))                           // search
      .mockResolvedValueOnce(okJson({ id: "file-new-id" }))                   // multipart create
      .mockResolvedValueOnce(okJson({ id: "perm-id" }));                      // permission

    const result = await drive.upsertClientSnapshot("cliente-1", "folder-x", {
      nombre: "Juan",
    });

    expect(result).toEqual({ fileId: "file-new-id" });
    expect(fetchMock).toHaveBeenCalledTimes(3);

    // Call 1: search
    const searchCall = captureCall(fetchMock, 0);
    const decodedSearchUrl = decodeURIComponent(searchCall.url);
    expect(decodedSearchUrl).toContain("client-cliente-1.json");
    expect(decodedSearchUrl).toContain("folder-x");

    // Call 2: multipart create — must hit the UPLOAD endpoint with uploadType=multipart
    const createCall = captureCall(fetchMock, 1);
    expect(createCall.method).toBe("POST");
    expect(createCall.url).toBe(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart",
    );
    expect(createCall.headers["Authorization"]).toBe(authHeader());
    // Content-Type must be multipart/related with a boundary
    expect(createCall.headers["Content-Type"]).toMatch(/^multipart\/related; boundary=.+/);

    // The raw multipart body must contain BOTH the metadata part and the media
    // part carrying the actual JSON content — this is what the create bug missed.
    const rawBody = createCall.body as string;
    expect(typeof rawBody).toBe("string");
    expect(rawBody).toContain("application/json");
    // metadata part: name + parents
    expect(rawBody).toContain('"name":"client-cliente-1.json"');
    expect(rawBody).toContain('"parents":["folder-x"]');
    // media part: the actual snapshot content
    expect(rawBody).toContain('"nombre":"Juan"');

    // Call 3: permission — must be POST to /files/{id}/permissions
    const permCall = captureCall(fetchMock, 2);
    expect(permCall.method).toBe("POST");
    expect(permCall.url).toBe(
      "https://www.googleapis.com/drive/v3/files/file-new-id/permissions",
    );
    expect(permCall.body).toEqual({ role: "reader", type: "anyone" });
    expect(permCall.headers["Authorization"]).toBe(authHeader());
  });
});

// ── upsertClientSnapshot — update path ───────────────────────────────────────

describe("makeDriveShare — upsertClientSnapshot (update)", () => {
  let drive: DriveShare;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    drive = makeDriveShare(fakeAuth());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("patches existing file content and does NOT create a permission", async () => {
    // Call 1: search → found
    // Call 2: media PATCH
    fetchMock
      .mockResolvedValueOnce(
        okJson({ files: [{ id: "existing-file-id", name: "client-cliente-2.json" }] }),
      )
      .mockResolvedValueOnce(okJson({ id: "existing-file-id" }));

    const result = await drive.upsertClientSnapshot("cliente-2", "folder-y", {
      nombre: "Maria",
    });

    expect(result).toEqual({ fileId: "existing-file-id" });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const patchCall = captureCall(fetchMock, 1);
    expect(patchCall.method).toBe("PATCH");
    expect(patchCall.url).toBe(
      "https://www.googleapis.com/upload/drive/v3/files/existing-file-id?uploadType=media",
    );
    expect(patchCall.headers["Authorization"]).toBe(authHeader());
    // captureCall already JSON.parses the body if valid JSON
    expect(patchCall.body).toEqual({ nombre: "Maria" });
  });
});

// ── getShareLink ──────────────────────────────────────────────────────────────

describe("makeDriveShare — getShareLink", () => {
  let drive: DriveShare;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    drive = makeDriveShare(fakeAuth());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns <baseUrl>/cliente/<fileId> when file exists", async () => {
    fetchMock.mockResolvedValue(
      okJson({ files: [{ id: "file-share-id", name: "client-cliente-3.json" }] }),
    );

    const link = await drive.getShareLink("cliente-3", "folder-z", "https://app.example.com");

    expect(link).toBe("https://app.example.com/cliente/file-share-id");
  });

  it("searches for the correct file name in the folder", async () => {
    fetchMock.mockResolvedValue(
      okJson({ files: [{ id: "fid", name: "client-cliente-4.json" }] }),
    );

    await drive.getShareLink("cliente-4", "folder-w", "https://base.com");

    const { url } = captureCall(fetchMock);
    const decoded = decodeURIComponent(url);
    expect(decoded).toContain("client-cliente-4.json");
    expect(decoded).toContain("folder-w");
  });

  it("throws when file is not found in folder", async () => {
    fetchMock.mockResolvedValue(okJson({ files: [] }));

    await expect(
      drive.getShareLink("cliente-missing", "folder-x", "https://base.com"),
    ).rejects.toThrow(/cliente-missing/);
  });
});

// ── error propagation ─────────────────────────────────────────────────────────

describe("makeDriveShare — error propagation", () => {
  let drive: DriveShare;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    drive = makeDriveShare(fakeAuth());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("throws with status context when ensureFolder search fails", async () => {
    fetchMock.mockResolvedValue(
      okJson({ error: { message: "Forbidden" } }, 403),
    );

    await expect(drive.ensureFolder()).rejects.toThrow(/403/);
  });
});
