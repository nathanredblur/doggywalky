import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  makeSheet,
  type SheetClient,
} from "@/google/sheetsClient";
import { spreadsheetName, TABS, HEADERS } from "@/config";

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

// ── makeSheet — appendRows ────────────────────────────────────────────────────

describe("makeSheet — appendRows", () => {
  let sheet: SheetClient;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    sheet = makeSheet(fakeAuth());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts to the correct append URL with RAW input option", async () => {
    fetchMock.mockResolvedValue(okJson({ updates: {} }));

    await sheet.appendRows("sheet-id-1", TABS.clientes, [["r1c1", "r1c2"]]);

    const { url, method, headers, body } = captureCall(fetchMock);
    expect(method).toBe("POST");
    expect(url).toBe(
      "https://sheets.googleapis.com/v4/spreadsheets/sheet-id-1/values/Clientes!A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS",
    );
    expect(headers["Authorization"]).toBe(authHeader());
    expect(body).toEqual({ values: [["r1c1", "r1c2"]] });
  });

  it("sends multiple rows at once", async () => {
    fetchMock.mockResolvedValue(okJson({ updates: {} }));

    await sheet.appendRows("sid", TABS.mascotas, [
      ["a", "b"],
      ["c", "d"],
    ]);

    const { body } = captureCall(fetchMock);
    expect(body).toEqual({ values: [["a", "b"], ["c", "d"]] });
  });
});

// ── makeSheet — updateRow ─────────────────────────────────────────────────────

describe("makeSheet — updateRow", () => {
  let sheet: SheetClient;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    sheet = makeSheet(fakeAuth());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("puts to correct range URL with 1-based row index", async () => {
    fetchMock.mockResolvedValue(okJson({ updatedRange: "Clientes!A3" }));

    await sheet.updateRow("sid2", TABS.clientes, 3, ["v1", "v2", "v3"]);

    const { url, method, headers, body } = captureCall(fetchMock);
    expect(method).toBe("PUT");
    expect(url).toBe(
      "https://sheets.googleapis.com/v4/spreadsheets/sid2/values/Clientes!A3?valueInputOption=RAW",
    );
    expect(headers["Authorization"]).toBe(authHeader());
    expect(body).toEqual({ values: [["v1", "v2", "v3"]] });
  });

  it("uses row index 1 for first row", async () => {
    fetchMock.mockResolvedValue(okJson({}));

    await sheet.updateRow("sid3", TABS.mascotas, 1, ["x"]);

    const { url } = captureCall(fetchMock);
    expect(url).toContain("!A1?valueInputOption=RAW");
  });
});

// ── makeSheet — readTab ───────────────────────────────────────────────────────

describe("makeSheet — readTab", () => {
  let sheet: SheetClient;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    sheet = makeSheet(fakeAuth());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("gets from the correct values URL", async () => {
    fetchMock.mockResolvedValue(
      okJson({ values: [["a", "b"], ["c", "d"]] }),
    );

    const rows = await sheet.readTab("sid4", TABS.clientes);

    const { url, method, headers } = captureCall(fetchMock);
    expect(method).toBe("GET");
    expect(url).toBe(
      "https://sheets.googleapis.com/v4/spreadsheets/sid4/values/Clientes",
    );
    expect(headers["Authorization"]).toBe(authHeader());
    expect(rows).toEqual([["a", "b"], ["c", "d"]]);
  });

  it("returns empty array when values field is missing", async () => {
    fetchMock.mockResolvedValue(okJson({ range: "Clientes!A1" }));

    const rows = await sheet.readTab("sid5", TABS.clientes);
    expect(rows).toEqual([]);
  });
});

// ── makeSheet — getModifiedTime ───────────────────────────────────────────────

describe("makeSheet — getModifiedTime", () => {
  let sheet: SheetClient;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    sheet = makeSheet(fakeAuth());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("gets the modifiedTime from Drive files endpoint", async () => {
    fetchMock.mockResolvedValue(
      okJson({ modifiedTime: "2024-01-15T10:30:00.000Z" }),
    );

    const t = await sheet.getModifiedTime("file-abc");

    const { url, method, headers } = captureCall(fetchMock);
    expect(method).toBe("GET");
    expect(url).toBe(
      "https://www.googleapis.com/drive/v3/files/file-abc?fields=modifiedTime",
    );
    expect(headers["Authorization"]).toBe(authHeader());
    expect(t).toBe("2024-01-15T10:30:00.000Z");
  });
});

// ── makeSheet — ensureWorkspace (found) ───────────────────────────────────────

describe("makeSheet — ensureWorkspace (found)", () => {
  let sheet: SheetClient;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    sheet = makeSheet(fakeAuth());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("searches Drive and returns existing spreadsheet id without creating", async () => {
    fetchMock.mockResolvedValue(
      okJson({
        files: [{ id: "existing-ss-id", name: spreadsheetName(2024) }],
      }),
    );

    const result = await sheet.ensureWorkspace(2024, "folder-id-1");

    expect(fetchMock).toHaveBeenCalledOnce();
    const { url, method, headers } = captureCall(fetchMock);
    expect(method).toBe("GET");
    expect(url).toContain("https://www.googleapis.com/drive/v3/files");
    const decoded = decodeURIComponent(url);
    expect(decoded).toContain("DogWalks_2024");
    expect(decoded).toContain("folder-id-1");
    expect(decoded).toContain("application/vnd.google-apps.spreadsheet");
    expect(decoded).toContain("trashed=false");
    expect(headers["Authorization"]).toBe(authHeader());
    expect(result).toEqual({ spreadsheetId: "existing-ss-id" });
  });
});

// ── makeSheet — findWorkspace ─────────────────────────────────────────────────

describe("makeSheet — findWorkspace (found)", () => {
  let sheet: SheetClient;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    sheet = makeSheet(fakeAuth());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns the id of the matching spreadsheet without creating anything", async () => {
    fetchMock.mockResolvedValue(
      okJson({ files: [{ id: "prev-ss-id", name: spreadsheetName(2025) }] }),
    );

    const result = await sheet.findWorkspace(2025, "folder-id-1");

    expect(fetchMock).toHaveBeenCalledOnce();
    const { url, method } = captureCall(fetchMock);
    expect(method).toBe("GET");
    const decoded = decodeURIComponent(url);
    expect(decoded).toContain("DogWalks_2025");
    expect(decoded).toContain("folder-id-1");
    expect(result).toBe("prev-ss-id");
  });
});

describe("makeSheet — findWorkspace (not found)", () => {
  let sheet: SheetClient;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    sheet = makeSheet(fakeAuth());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns null when no spreadsheet matches", async () => {
    fetchMock.mockResolvedValue(okJson({ files: [] }));

    const result = await sheet.findWorkspace(2025, "folder-id-1");

    expect(result).toBeNull();
  });
});

// ── makeSheet — ensureWorkspace (not found → create) ─────────────────────────

describe("makeSheet — ensureWorkspace (not found → create)", () => {
  let sheet: SheetClient;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    sheet = makeSheet(fakeAuth());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates spreadsheet via Sheets API with 3 tabs, moves it to folder, then appends headers", async () => {
    // Call 1: search → empty
    // Call 2: create spreadsheet via Sheets API (must declare the 3 tabs)
    // Call 3: move to folder via Drive PATCH (addParents)
    // Call 4..6: append header rows for the 3 base tabs
    fetchMock
      .mockResolvedValueOnce(okJson({ files: [] }))                          // search
      .mockResolvedValueOnce(okJson({ spreadsheetId: "new-ss-id" }))         // sheets create
      .mockResolvedValueOnce(okJson({ id: "new-ss-id" }))                    // drive move
      .mockResolvedValue(okJson({ updates: {} }));                            // header appends (3)

    const result = await sheet.ensureWorkspace(2024, "folder-id-2");

    expect(result).toEqual({ spreadsheetId: "new-ss-id" });
    expect(fetchMock).toHaveBeenCalledTimes(6);

    // Call 2: create via the SHEETS endpoint, declaring all three tabs so the
    // subsequent appends target existing sheets (the real bug: appending to a
    // tab that does not exist returns HTTP 400).
    const createCall = captureCall(fetchMock, 1);
    expect(createCall.method).toBe("POST");
    expect(createCall.url).toBe("https://sheets.googleapis.com/v4/spreadsheets");
    expect(createCall.body).toEqual({
      properties: { title: spreadsheetName(2024) },
      sheets: [
        { properties: { title: TABS.clientes } },
        { properties: { title: TABS.mascotas } },
        { properties: { title: TABS.saldosIniciales } },
      ],
    });

    // Call 3: move the spreadsheet into the app folder via Drive PATCH.
    const moveCall = captureCall(fetchMock, 2);
    expect(moveCall.method).toBe("PATCH");
    expect(moveCall.url).toBe(
      "https://www.googleapis.com/drive/v3/files/new-ss-id?addParents=folder-id-2",
    );

    // Calls 4, 5, 6 must be header appends for the 3 base tabs (which now exist).
    const appendCalls = [3, 4, 5].map((i) => captureCall(fetchMock, i));
    const appendUrls = appendCalls.map((c) => c.url);

    expect(appendUrls[0]).toContain("/values/Clientes!A1:append");
    expect(appendUrls[1]).toContain("/values/Mascotas!A1:append");
    expect(appendUrls[2]).toContain("/values/Saldos_Iniciales!A1:append");

    // Each append sends the correct header row
    expect(appendCalls[0]!.body).toEqual({ values: [[...HEADERS.clientes]] });
    expect(appendCalls[1]!.body).toEqual({ values: [[...HEADERS.mascotas]] });
    expect(appendCalls[2]!.body).toEqual({ values: [[...HEADERS.saldosIniciales]] });
  });
});

// ── makeSheet — ensureTab ─────────────────────────────────────────────────────

describe("makeSheet — ensureTab (tab already exists)", () => {
  let sheet: SheetClient;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    sheet = makeSheet(fakeAuth());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("does not call batchUpdate if the tab already exists", async () => {
    fetchMock.mockResolvedValue(
      okJson({ sheets: [{ properties: { title: "Movimientos_2026_07" } }] }),
    );

    await sheet.ensureTab("sid", "Movimientos_2026_07");

    expect(fetchMock).toHaveBeenCalledOnce();
    const { method, url } = captureCall(fetchMock);
    expect(method).toBe("GET");
    expect(url).toContain("?fields=sheets.properties.title");
  });

  it("returns false when the tab already exists", async () => {
    fetchMock.mockResolvedValue(
      okJson({ sheets: [{ properties: { title: "Movimientos_2026_07" } }] }),
    );

    const created = await sheet.ensureTab("sid", "Movimientos_2026_07");
    expect(created).toBe(false);
  });
});

describe("makeSheet — ensureTab (tab does not exist)", () => {
  let sheet: SheetClient;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    sheet = makeSheet(fakeAuth());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("calls batchUpdate addSheet when tab is missing", async () => {
    fetchMock
      .mockResolvedValueOnce(okJson({ sheets: [{ properties: { title: "Clientes" } }] }))
      .mockResolvedValueOnce(okJson({ replies: [{}] }));

    await sheet.ensureTab("sid", "Movimientos_2026_07");

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const batchCall = captureCall(fetchMock, 1);
    expect(batchCall.method).toBe("POST");
    expect(batchCall.url).toContain(":batchUpdate");
    expect(batchCall.body).toEqual({
      requests: [{ addSheet: { properties: { title: "Movimientos_2026_07" } } }],
    });
  });

  it("returns true when the tab was newly created", async () => {
    fetchMock
      .mockResolvedValueOnce(okJson({ sheets: [{ properties: { title: "Clientes" } }] }))
      .mockResolvedValueOnce(okJson({ replies: [{}] }));

    const created = await sheet.ensureTab("sid", "Movimientos_2026_07");
    expect(created).toBe(true);
  });
});

// ── makeSheet — error propagation ─────────────────────────────────────────────

describe("makeSheet — error propagation", () => {
  let sheet: SheetClient;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    sheet = makeSheet(fakeAuth());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("throws with context when appendRows fails with 403", async () => {
    fetchMock.mockResolvedValue(
      okJson({ error: { message: "Insufficient permissions" } }, 403),
    );

    await expect(sheet.appendRows("sid", TABS.clientes, [["a"]])).rejects.toThrow(
      /403/,
    );
  });

  it("throws with context when readTab fails with 404", async () => {
    fetchMock.mockResolvedValue(okJson({ error: { message: "Not found" } }, 404));

    await expect(sheet.readTab("sid", TABS.clientes)).rejects.toThrow(/404/);
  });
});
