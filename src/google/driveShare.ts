// ── driveShare ────────────────────────────────────────────────────────────────
// Browser-side Drive operations: app folder management and public client
// snapshot files. All requests use makeHttpClient for Bearer auth.

import { makeHttpClient, type AuthLike } from "@/google/httpClient";
import { APP_FOLDER_NAME } from "@/config";

const DRIVE_FILES = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface DriveShare {
  /**
   * Find or create the app folder (APP_FOLDER_NAME) at Drive root.
   * Returns the folderId.
   */
  ensureFolder(): Promise<string>;

  /**
   * Create or update a public client snapshot file (`client-<clienteId>.json`)
   * inside `folderId`. On create, sets a reader-for-anyone permission.
   * Returns the fileId.
   */
  upsertClientSnapshot(
    clienteId: string,
    folderId: string,
    data: unknown,
  ): Promise<{ fileId: string }>;

  /**
   * Resolve the share link for a client snapshot.
   * Returns `<baseUrl>/cliente/<fileId>`.
   * `baseUrl` defaults to `location.origin` — pass a value in tests.
   */
  getShareLink(clienteId: string, folderId: string, baseUrl?: string): Promise<string>;
}

// ── Internal helpers ──────────────────────────────────────────────────────────

interface DriveFile {
  id: string;
  name: string;
}

interface DriveListResponse {
  files: DriveFile[];
}

function snapshotName(clienteId: string): string {
  return `client-${clienteId}.json`;
}

async function searchFiles(
  http: ReturnType<typeof makeHttpClient>,
  query: string,
): Promise<DriveFile[]> {
  const url = `${DRIVE_FILES}?q=${encodeURIComponent(query)}`;
  const resp = await http.get<DriveListResponse>(url, "searchFiles");
  return resp.files;
}

// ── makeDriveShare ────────────────────────────────────────────────────────────

export function makeDriveShare(auth: AuthLike): DriveShare {
  const http = makeHttpClient(auth);

  return {
    async ensureFolder() {
      const q = [
        `name='${APP_FOLDER_NAME}'`,
        `mimeType='application/vnd.google-apps.folder'`,
        `trashed=false`,
      ].join(" and ");

      const files = await searchFiles(http, q);
      if (files.length > 0) {
        return files[0]!.id;
      }

      const created = await http.post<DriveFile>(
        DRIVE_FILES,
        { name: APP_FOLDER_NAME, mimeType: "application/vnd.google-apps.folder" },
        "ensureFolder: create",
      );
      return created.id;
    },

    async upsertClientSnapshot(clienteId, folderId, data) {
      const fileName = snapshotName(clienteId);
      const q = [
        `name='${fileName}'`,
        `'${folderId}' in parents`,
        `trashed=false`,
      ].join(" and ");

      const files = await searchFiles(http, q);

      if (files.length > 0) {
        // Update existing file via media upload PATCH.
        const fileId = files[0]!.id;
        const uploadUrl = `${DRIVE_UPLOAD}/${fileId}?uploadType=media`;
        await http.patch(
          uploadUrl,
          JSON.stringify(data),
          "application/json",
          "upsertClientSnapshot: update",
        );
        return { fileId };
      }

      // Create new file.
      const created = await http.post<DriveFile>(
        DRIVE_FILES,
        {
          name: fileName,
          mimeType: "application/json",
          parents: [folderId],
        },
        "upsertClientSnapshot: create",
      );

      // Grant public read access.
      await http.post(
        `${DRIVE_FILES}/${created.id}/permissions`,
        { role: "reader", type: "anyone" },
        "upsertClientSnapshot: permission",
      );

      return { fileId: created.id };
    },

    async getShareLink(clienteId, folderId, baseUrl) {
      const resolvedBase = baseUrl ?? location.origin;
      const fileName = snapshotName(clienteId);
      const q = [
        `name='${fileName}'`,
        `'${folderId}' in parents`,
        `trashed=false`,
      ].join(" and ");

      const files = await searchFiles(http, q);
      if (files.length === 0) {
        throw new Error(
          `getShareLink: snapshot not found for cliente ${clienteId} in folder ${folderId}`,
        );
      }

      return `${resolvedBase}/cliente/${files[0]!.id}`;
    },
  };
}
