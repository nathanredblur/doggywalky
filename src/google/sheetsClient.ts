// ── sheetsClient ──────────────────────────────────────────────────────────────
// Browser-side REST client for Google Sheets API v4 and Drive v3.
// All requests go through makeHttpClient which adds Bearer auth.

import { makeHttpClient, type AuthLike } from "@/google/httpClient";
import { spreadsheetName, TABS, HEADERS } from "@/config";

const SHEETS_BASE = "https://sheets.googleapis.com/v4/spreadsheets";
const DRIVE_FILES = "https://www.googleapis.com/drive/v3/files";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface SheetClient {
  /**
   * Find or create a spreadsheet named `spreadsheetName(year)` inside
   * `folderId`. If created, initialises the three base tabs with their header
   * rows. Returns the spreadsheet id.
   */
  ensureWorkspace(year: number, folderId: string): Promise<{ spreadsheetId: string }>;

  /**
   * Find an existing spreadsheet named `spreadsheetName(year)` inside
   * `folderId` without creating one. Returns its id, or null if none exists.
   */
  findWorkspace(year: number, folderId: string): Promise<string | null>;

  /**
   * Append `rows` to `tab` in the given spreadsheet (RAW input).
   */
  appendRows(spreadsheetId: string, tab: string, rows: string[][]): Promise<void>;

  /**
   * Overwrite a single row. `rowIndex` is 1-based (row 1 = header row).
   */
  updateRow(
    spreadsheetId: string,
    tab: string,
    rowIndex: number,
    values: string[],
  ): Promise<void>;

  /** Read all values from a tab. Returns an empty array if the tab is empty. */
  readTab(spreadsheetId: string, tab: string): Promise<string[][]>;

  /** Return the RFC3339 modifiedTime string of a Drive file. */
  getModifiedTime(fileId: string): Promise<string>;

  /**
   * Ensure a tab (sheet) with `title` exists in the spreadsheet. If it already
   * exists this is a no-op and returns false; otherwise creates it via
   * batchUpdate and returns true.
   */
  ensureTab(spreadsheetId: string, title: string): Promise<boolean>;
}

// ── Drive list response shape ─────────────────────────────────────────────────

interface DriveFile {
  id: string;
  name: string;
}

interface DriveListResponse {
  files: DriveFile[];
}

// ── makeSheet ─────────────────────────────────────────────────────────────────

export function makeSheet(auth: AuthLike): SheetClient {
  const http = makeHttpClient(auth);

  return {
    async findWorkspace(year, folderId) {
      const name = spreadsheetName(year);
      const q = [
        `name='${name}'`,
        `mimeType='application/vnd.google-apps.spreadsheet'`,
        `'${folderId}' in parents`,
        `trashed=false`,
      ].join(" and ");
      const searchUrl = `${DRIVE_FILES}?q=${encodeURIComponent(q)}`;

      const list = await http.get<DriveListResponse>(
        searchUrl,
        "findWorkspace: search",
      );
      return list.files.length > 0 ? list.files[0]!.id : null;
    },

    async ensureWorkspace(year, folderId) {
      const name = spreadsheetName(year);
      const existing = await this.findWorkspace(year, folderId);
      if (existing !== null) {
        return { spreadsheetId: existing };
      }

      // Create the spreadsheet via the Sheets API, declaring the three base
      // tabs up front. Creating via Drive would leave only "Sheet1", so the
      // header appends below would target non-existent tabs (HTTP 400).
      const created = await http.post<{ spreadsheetId: string }>(
        SHEETS_BASE,
        {
          properties: { title: name },
          sheets: [
            { properties: { title: TABS.clientes } },
            { properties: { title: TABS.mascotas } },
            { properties: { title: TABS.saldosIniciales } },
          ],
        },
        "ensureWorkspace: create",
      );

      const ssId = created.spreadsheetId;

      // Sheets API cannot set a parent folder on create; move it via Drive.
      await http.patch(
        `${DRIVE_FILES}/${ssId}?addParents=${folderId}`,
        "{}",
        "application/json",
        "ensureWorkspace: move",
      );

      // Initialise base tabs with header rows.
      await this.appendRows(ssId, TABS.clientes, [[...HEADERS.clientes]]);
      await this.appendRows(ssId, TABS.mascotas, [[...HEADERS.mascotas]]);
      await this.appendRows(ssId, TABS.saldosIniciales, [[...HEADERS.saldosIniciales]]);

      return { spreadsheetId: ssId };
    },

    async appendRows(spreadsheetId, tab, rows) {
      const url = `${SHEETS_BASE}/${spreadsheetId}/values/${tab}!A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
      await http.post(url, { values: rows }, "appendRows");
    },

    async updateRow(spreadsheetId, tab, rowIndex, values) {
      // rowIndex is 1-based: row 1 is the header row.
      const url =
        `${SHEETS_BASE}/${spreadsheetId}/values/${tab}!A${rowIndex}?valueInputOption=RAW`;
      await http.put(url, { values: [values] }, "updateRow");
    },

    async readTab(spreadsheetId, tab) {
      const url = `${SHEETS_BASE}/${spreadsheetId}/values/${tab}`;
      const data = await http.get<{ values?: string[][] }>(url, "readTab");
      return data.values ?? [];
    },

    async getModifiedTime(fileId) {
      const url = `${DRIVE_FILES}/${fileId}?fields=modifiedTime`;
      const data = await http.get<{ modifiedTime: string }>(url, "getModifiedTime");
      return data.modifiedTime;
    },

    async ensureTab(spreadsheetId, title) {
      // Fetch the spreadsheet metadata to see which sheets exist.
      const metaUrl = `${SHEETS_BASE}/${spreadsheetId}?fields=sheets.properties.title`;
      const meta = await http.get<{ sheets: { properties: { title: string } }[] }>(
        metaUrl,
        "ensureTab: get sheets",
      );
      const exists = meta.sheets.some((s) => s.properties.title === title);
      if (exists) return false;

      // Create the sheet via batchUpdate.
      await http.post(
        `${SHEETS_BASE}/${spreadsheetId}:batchUpdate`,
        { requests: [{ addSheet: { properties: { title } } }] },
        "ensureTab: addSheet",
      );
      return true;
    },
  };
}
