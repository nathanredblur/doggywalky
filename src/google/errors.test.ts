import { describe, it, expect } from "vitest";
import {
  isDriveQuotaError,
  isPermissionDeniedError,
  isNetworkError,
  isPopupBlockedError,
  classifySignInError,
} from "@/google/errors";

// A representative permission-denied body from the Sheets API append call.
const PERMISSION_ERR = new Error(
  "appendRows: HTTP 403 — https://sheets.googleapis.com/v4/spreadsheets/x/values/Saldos_Iniciales!A1:append\n" +
    '{"error":{"code":403,"message":"The caller does not have permission","status":"PERMISSION_DENIED"}}',
);

describe("isDriveQuotaError", () => {
  it("matches the Drive storageQuotaExceeded reason in the body", () => {
    const err = new Error(
      "ensureWorkspace: create: HTTP 403 — https://sheets.googleapis.com/...\n" +
        '{"error":{"errors":[{"domain":"usageLimits","reason":"storageQuotaExceeded",' +
        '"message":"The user\'s Drive storage quota has been exceeded."}],"code":403}}',
    );
    expect(isDriveQuotaError(err)).toBe(true);
  });

  it("matches the human-readable 'storage quota' message", () => {
    expect(
      isDriveQuotaError(new Error("The user's Drive storage quota has been exceeded.")),
    ).toBe(true);
  });

  it("is false for unrelated errors", () => {
    expect(isDriveQuotaError(new Error("HTTP 401 — unauthorized"))).toBe(false);
    expect(isDriveQuotaError(new Error("timeout"))).toBe(false);
  });

  it("handles non-Error values", () => {
    expect(isDriveQuotaError("storageQuotaExceeded")).toBe(true);
    expect(isDriveQuotaError(null)).toBe(false);
  });
});

describe("isPermissionDeniedError", () => {
  it("matches PERMISSION_DENIED bodies", () => {
    expect(isPermissionDeniedError(PERMISSION_ERR)).toBe(true);
  });

  it("matches the human-readable 'does not have permission' message", () => {
    expect(
      isPermissionDeniedError(new Error("The caller does not have permission")),
    ).toBe(true);
  });

  it("is false for a quota 403 (that is a different, more specific case)", () => {
    const quota = new Error(
      'HTTP 403 — {"error":{"reason":"storageQuotaExceeded","status":"PERMISSION_DENIED"}}',
    );
    expect(isPermissionDeniedError(quota)).toBe(false);
  });

  it("is false for unrelated errors", () => {
    expect(isPermissionDeniedError(new Error("HTTP 404 — not found"))).toBe(false);
  });
});

describe("isNetworkError", () => {
  it("matches fetch failures across browsers", () => {
    expect(isNetworkError(new Error("Failed to fetch"))).toBe(true);
    expect(isNetworkError(new Error("NetworkError when attempting to fetch resource"))).toBe(true);
    expect(isNetworkError(new Error("Load failed"))).toBe(true);
  });

  it("matches the GIS SDK load failure and timeouts", () => {
    expect(
      isNetworkError(new Error("No se pudo cargar Google Identity Services. Verifica tu conexión.")),
    ).toBe(true);
    expect(isNetworkError(new Error("timeout"))).toBe(true);
  });

  it("is false for HTTP status errors", () => {
    expect(isNetworkError(PERMISSION_ERR)).toBe(false);
  });
});

describe("isPopupBlockedError", () => {
  it("matches GIS popup/consent errors", () => {
    expect(isPopupBlockedError(new Error("GIS error: popup_closed"))).toBe(true);
    expect(isPopupBlockedError(new Error("GIS error: popup_failed_to_open"))).toBe(true);
    expect(isPopupBlockedError(new Error("GIS error: access_denied"))).toBe(true);
  });

  it("is false for unrelated errors", () => {
    expect(isPopupBlockedError(PERMISSION_ERR)).toBe(false);
  });
});

describe("classifySignInError", () => {
  it("prefers the specific quota case over permission", () => {
    const quota = new Error(
      'HTTP 403 — {"error":{"reason":"storageQuotaExceeded","status":"PERMISSION_DENIED"}}',
    );
    expect(classifySignInError(quota)).toBe("quota");
  });

  it("classifies the reported 403 as permission", () => {
    expect(classifySignInError(PERMISSION_ERR)).toBe("permission");
  });

  it("classifies GIS errors as popup", () => {
    expect(classifySignInError(new Error("GIS error: popup_closed"))).toBe("popup");
  });

  it("classifies fetch failures as network", () => {
    expect(classifySignInError(new Error("Failed to fetch"))).toBe("network");
  });

  it("falls back to generic for anything else", () => {
    expect(classifySignInError(new Error("boom"))).toBe("generic");
    expect(classifySignInError(null)).toBe("generic");
  });
});
