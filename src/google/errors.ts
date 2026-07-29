// Classifiers for Google API / sign-in errors surfaced through makeHttpClient,
// which embeds the HTTP status and response body in the thrown Error's message,
// and through gisTokenClient, which throws "GIS error: <type>" for popup/consent
// failures. classifySignInError maps any of these to a stable code the UI and
// analytics key off.

export type SignInErrorCode = "quota" | "permission" | "network" | "popup" | "generic";

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * True when `err` is a Google Drive/Sheets "out of storage" error. The API
 * responds with HTTP 403 and reason `storageQuotaExceeded` ("The user's Drive
 * storage quota has been exceeded."), both matched against the error message.
 */
export function isDriveQuotaError(err: unknown): boolean {
  const msg = messageOf(err);
  return /storagequotaexceeded/i.test(msg) || /storage quota/i.test(msg);
}

/**
 * True when the signed-in account may read but not write the target file: the
 * Sheets/Drive API responds HTTP 403 with `PERMISSION_DENIED` / "The caller
 * does not have permission". Excludes the more specific quota case so callers
 * can branch on it separately.
 */
export function isPermissionDeniedError(err: unknown): boolean {
  if (isDriveQuotaError(err)) return false;
  const msg = messageOf(err);
  return /permission_denied/i.test(msg) || /does not have permission/i.test(msg);
}

/**
 * True when the failure looks like a lost/blocked network connection: a fetch
 * that never reached the server (browser-specific messages) or the Google
 * Identity Services script failing to load / timing out.
 */
export function isNetworkError(err: unknown): boolean {
  const msg = messageOf(err);
  return (
    /failed to fetch/i.test(msg) ||
    /networkerror/i.test(msg) ||
    /load failed/i.test(msg) ||
    /no se pudo cargar google identity/i.test(msg) ||
    /\btimeout\b/i.test(msg)
  );
}

/**
 * True for Google Identity Services popup/consent failures — the popup was
 * blocked or closed, or the user dismissed consent. gisTokenClient reports
 * these as "GIS error: <type>".
 */
export function isPopupBlockedError(err: unknown): boolean {
  return /gis error/i.test(messageOf(err));
}

/**
 * Map a sign-in / first-run setup error to a stable code. Order matters: the
 * quota 403 is a special case of a permission 403, so it is checked first.
 */
export function classifySignInError(err: unknown): SignInErrorCode {
  if (isDriveQuotaError(err)) return "quota";
  if (isPermissionDeniedError(err)) return "permission";
  if (isPopupBlockedError(err)) return "popup";
  if (isNetworkError(err)) return "network";
  return "generic";
}
