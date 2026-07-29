// ── sync ──────────────────────────────────────────────────────────────────────
// Orchestrates push (outbox → sheets) and pull (sheets → local) sync, plus
// periodic rollover to ensure month/year structure exists.

import type { SheetClient } from "@/google/sheetsClient";
import type { DriveShare } from "@/google/driveShare";
import type { Operacion, Movimiento, SaldoInicial } from "@/domain/types";
import { TABS, HEADERS, movimientosTab } from "@/config";
import {
  clienteAFila,
  mascotaAFila,
  movimientoAFila,
  filaACliente,
  filaAMascota,
  filaAMovimiento,
  filaASaldoInicial,
  saldoInicialAFila,
} from "@/google/rowMapping";
import { mesDe, saldoInicialVigente } from "@/domain/cierre";
import { construirSnapshot, saldoCliente } from "@/domain/saldo";

// ── Collaborator interfaces used by createSync ────────────────────────────────
// These are structural subsets so the real classes satisfy them automatically,
// while tests can pass plain objects with vi.fn() stubs.

export interface SyncOutbox {
  pending(): Promise<Operacion[]>;
  markSynced(id: string): Promise<void>;
  clear(): Promise<void>;
}

export interface SyncLocal {
  putCliente: (c: import("@/domain/types").Cliente) => Promise<void>;
  getCliente: (id: string) => Promise<import("@/domain/types").Cliente | undefined>;
  getClientes: () => Promise<import("@/domain/types").Cliente[]>;
  putMascota: (m: import("@/domain/types").Mascota) => Promise<void>;
  getMascotas: () => Promise<import("@/domain/types").Mascota[]>;
  putMovimiento: (m: Movimiento) => Promise<void>;
  getMovimientos: () => Promise<Movimiento[]>;
  getMovimientosPorMes: (mes: string) => Promise<Movimiento[]>;
  getSyncCursor: () => Promise<{ modifiedTime: string; mes: string; lastRow: number } | undefined>;
  setSyncCursor: (c: { modifiedTime: string; mes: string; lastRow: number }) => Promise<void>;
  getClientesConLink: () => Promise<string[]>;
  addClienteConLink: (id: string) => Promise<void>;
  getSaldosIniciales: () => Promise<SaldoInicial[]>;
  putSaldoInicial: (s: SaldoInicial) => Promise<void>;
  clearClientes: () => Promise<void>;
  clearMascotas: () => Promise<void>;
  clearMovimientos: () => Promise<void>;
  clearSaldosIniciales: () => Promise<void>;
  clearSyncCursor: () => Promise<void>;
  clearActiveWalks: () => void;
}

export interface SyncDeps {
  sheets: SheetClient;
  drive: DriveShare;
  outbox: SyncOutbox;
  local: SyncLocal;
  now: () => Date;
  dispositivo: string;
}

export interface Sync {
  pushPending(): Promise<void>;
  refresh(): Promise<void>;
  /**
   * Ensure the year spreadsheet, current-month tab and Saldos_Iniciales exist.
   * Returns the resolved app `folderId` so callers reuse it instead of issuing a
   * second `ensureFolder` — a duplicate Drive search that can race the just-made
   * folder (eventually-consistent index) and create a duplicate app folder.
   */
  ensurePeriodo(): Promise<{ folderId: string }>;
  /**
   * Rebuild the local cache for a fresh interactive login. `push: true` (same
   * account) flushes pending changes before wiping and re-reading; `push: false`
   * (a different account) discards the pending outbox and active walks instead
   * of pushing them to the new account's sheet. `ensurePeriodo` runs before any
   * workspace resolution so a year-boundary rollover is not skipped.
   */
  rebuildForLogin(opts: { push: boolean }): Promise<{ folderId: string }>;
  rebuildFromSheet(): Promise<void>;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Find the 1-based row index of an entity by id (col index 0) in a tab.
 * Returns null if not found. Accounts for the header row being row 1.
 */
function findRowIndex(rows: string[][], id: string): number | null {
  // rows[0] is header (spreadsheet row 1), rows[1] is data row 2, etc.
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (row !== undefined && row[0] === id) {
      return i + 1; // convert 0-based array index to 1-based spreadsheet row
    }
  }
  return null;
}

/**
 * Guarantee the Movimientos `tab` exists and carries its header row before any
 * append/upsert of a movimiento. This closes the gap where a tab deleted and
 * recreated mid-session (i.e. without re-running ensurePeriodo at login) stays
 * headerless, which in turn breaks findRowIndex's "row 1 is the header"
 * assumption and produces duplicate/ghost rows.
 *
 * Rules (clean-sheet scope):
 * - Tab MISSING → create it (ensureTab) and append the header.
 * - Tab EMPTY (0 rows) → append the header (lands at row 1).
 * - Tab's first row IS the header → no-op.
 * - Tab NON-EMPTY but first row is NOT the header → left untouched (an already
 *   corrupted tab is out of scope; the user validates from a clean sheet).
 *
 * `ensured` memoizes per pushPending pass so the header is guaranteed at most
 * once per tab per flush, while still re-checking on the next flush (a tab
 * recreated between flushes must be re-ensured).
 */
async function ensureMovimientosHeader(
  deps: SyncDeps,
  spreadsheetId: string,
  tab: string,
  ensured: Set<string>,
): Promise<void> {
  if (ensured.has(tab)) return;
  ensured.add(tab);

  const created = await deps.sheets.ensureTab(spreadsheetId, tab);
  if (created) {
    await deps.sheets.appendRows(spreadsheetId, tab, [[...HEADERS.movimientos]]);
    return;
  }

  const rows = await deps.sheets.readTab(spreadsheetId, tab);
  const primeraFila = rows[0];
  if (primeraFila === undefined) {
    // Existing but empty tab (the recreated-empty case) → header at row 1.
    await deps.sheets.appendRows(spreadsheetId, tab, [[...HEADERS.movimientos]]);
  }
  // A non-empty tab whose first row is not the header is intentionally left
  // untouched (out of scope).
}

/**
 * Update the row with `id` in `tab`, or append it when absent. Locating a row
 * requires reading the tab; the header occupies row 1 so data starts at row 2.
 */
async function upsertRow(
  deps: SyncDeps,
  spreadsheetId: string,
  tab: string,
  id: string,
  fila: string[],
): Promise<void> {
  const rows = await deps.sheets.readTab(spreadsheetId, tab);
  const rowIdx = findRowIndex(rows, id);
  if (rowIdx !== null) {
    await deps.sheets.updateRow(spreadsheetId, tab, rowIdx, fila);
  } else {
    await deps.sheets.appendRows(spreadsheetId, tab, [fila]);
  }
}

/**
 * Apply a single queued operation to the spreadsheet. Returns the affected
 * clienteId for movimiento operations (so its snapshot can be regenerated), or
 * null for entity operations.
 */
async function applyOp(
  op: Operacion,
  spreadsheetId: string,
  deps: SyncDeps,
  ensuredMovimientos: Set<string>,
): Promise<string | null> {
  switch (op.tipo) {
    case "crear_cliente":
      await deps.sheets.appendRows(spreadsheetId, TABS.clientes, [clienteAFila(op.payload)]);
      return null;

    case "actualizar_cliente":
      await upsertRow(deps, spreadsheetId, TABS.clientes, op.payload.id, clienteAFila(op.payload));
      return null;

    case "crear_mascota":
      await deps.sheets.appendRows(spreadsheetId, TABS.mascotas, [mascotaAFila(op.payload)]);
      return null;

    case "actualizar_mascota":
      await upsertRow(deps, spreadsheetId, TABS.mascotas, op.payload.id, mascotaAFila(op.payload));
      return null;

    case "agregar_movimiento": {
      const tab = movimientosTab(mesDe(op.payload.fechaHora));
      await ensureMovimientosHeader(deps, spreadsheetId, tab, ensuredMovimientos);
      await deps.sheets.appendRows(spreadsheetId, tab, [movimientoAFila(op.payload)]);
      return op.payload.clienteId;
    }

    case "actualizar_movimiento": {
      const tab = movimientosTab(mesDe(op.payload.fechaHora));
      await ensureMovimientosHeader(deps, spreadsheetId, tab, ensuredMovimientos);
      await upsertRow(deps, spreadsheetId, tab, op.payload.id, movimientoAFila(op.payload));
      return op.payload.clienteId;
    }
  }
}

// ── Snapshot regeneration ─────────────────────────────────────────────────────

async function regenerateSnapshot(
  clienteId: string,
  folderId: string,
  deps: SyncDeps,
  nowIso: string,
): Promise<void> {
  const cliente = await deps.local.getCliente(clienteId);
  if (!cliente) return;

  const saldosIniciales = await deps.local.getSaldosIniciales();
  const mes = mesDe(nowIso);
  const movimientos = await deps.local.getMovimientosPorMes(mes);
  // Invariant: an opening balance for `mes` always exists here — ensurePeriodo
  // writes the current month's Saldos_Iniciales before movimientos are pushed.
  // saldoInicialVigente therefore resolves to a real base, not a 0 fallback.
  const saldo = saldoInicialVigente(clienteId, saldosIniciales, movimientos, mes);
  const saldoFinal = saldoCliente(
    saldo,
    movimientos.filter((m) => m.clienteId === clienteId),
  );
  const mascotas = await deps.local.getMascotas();
  const snapshot = construirSnapshot(cliente, saldoFinal, movimientos, nowIso, mascotas);

  await deps.drive.upsertClientSnapshot(clienteId, folderId, snapshot);
}

// ── createSync ────────────────────────────────────────────────────────────────

export function createSync(deps: SyncDeps): Sync {
  // Workspace is resolved lazily once per createSync instance.
  let workspacePromise: Promise<{ spreadsheetId: string; folderId: string }> | null = null;

  function resolveWorkspace() {
    if (!workspacePromise) {
      workspacePromise = (async () => {
        const folderId = await deps.drive.ensureFolder();
        const year = deps.now().getUTCFullYear();
        const { spreadsheetId } = await deps.sheets.ensureWorkspace(year, folderId);
        return { spreadsheetId, folderId };
      })();
    }
    return workspacePromise;
  }

  /**
   * Copy Clientes/Mascotas from the prior year and carry closing balances into
   * the newly created current-year spreadsheet. Degrades to a no-op when the
   * prior year's spreadsheet does not exist.
   */
  async function rolloverFromPriorYear(
    currentYear: number,
    folderId: string,
    newSpreadsheetId: string,
  ): Promise<void> {
    const priorId = await deps.sheets.findWorkspace(currentYear - 1, folderId);
    if (priorId === null) return; // no prior year — start fresh

    // Copy Clientes and Mascotas rows verbatim (already sheet-shaped).
    const priorClientes = await deps.sheets.readTab(priorId, TABS.clientes);
    const clienteData = priorClientes.slice(1).filter((r) => filaACliente(r) !== null);
    if (clienteData.length > 0) {
      await deps.sheets.appendRows(newSpreadsheetId, TABS.clientes, clienteData);
    }

    const priorMascotas = await deps.sheets.readTab(priorId, TABS.mascotas);
    const mascotaData = priorMascotas.slice(1).filter((r) => filaAMascota(r) !== null);
    if (mascotaData.length > 0) {
      await deps.sheets.appendRows(newSpreadsheetId, TABS.mascotas, mascotaData);
    }

    // Carry closing balances as the first-month opening for the new year.
    const priorSaldoRows = await deps.sheets.readTab(priorId, TABS.saldosIniciales);
    const priorSaldos: SaldoInicial[] = [];
    for (const row of priorSaldoRows.slice(1)) {
      const s = filaASaldoInicial(row);
      if (s !== null) priorSaldos.push(s);
    }

    // Read the prior December movimientos — the tab name is deterministic, so
    // no enumeration is needed. A missing tab makes readTab throw (HTTP 400 on
    // a real Sheets backend), so guard it and degrade to no movimientos; the
    // rollover still carries the opening balances from priorSaldos.
    const decemberTab = movimientosTab(`${currentYear - 1}-12`);
    const decemberMovs: Movimiento[] = [];
    try {
      const decemberRows = await deps.sheets.readTab(priorId, decemberTab);
      for (const row of decemberRows.slice(1)) {
        const m = filaAMovimiento(row);
        if (m !== null) decemberMovs.push(m);
      }
    } catch {
      // No December tab — leave decemberMovs empty.
    }

    const primerMes = `${currentYear}-01`;
    const carried: string[][] = [];
    for (const row of clienteData) {
      const cliente = filaACliente(row);
      if (cliente === null) continue;
      // Evaluate at the first month of the new year: saldoInicialVigente picks
      // the latest prior-year opening base and applies the December movimientos
      // (the only prior-year months in [base, primerMes) not already folded
      // into an opening) to produce the real year-end closing balance.
      const saldo = saldoInicialVigente(cliente.id, priorSaldos, decemberMovs, primerMes);
      carried.push(
        saldoInicialAFila({ mes: primerMes, clienteId: cliente.id, horasIniciales: saldo }),
      );
    }
    if (carried.length > 0) {
      await deps.sheets.appendRows(newSpreadsheetId, TABS.saldosIniciales, carried);
    }
  }

  // ── Concurrency guards ──────────────────────────────────────────────────────
  // Both pushPending and refresh are triggered from multiple entry points
  // (mount, visibility, focus). Coalesce concurrent callers so they share the
  // same in-flight promise instead of running duplicate passes.

  let pushInFlight: Promise<void> | null = null;
  let refreshInFlight: Promise<void> | null = null;

  // ── Unguarded work bodies ───────────────────────────────────────────────────
  // The public pushPending/refresh wrap these with in-flight coalescing.
  // rebuildFromSheet calls them DIRECTLY so recovery is never coalesced with an
  // ambient (focus/visibility) refresh that read the cursor before it was cleared.

  async function doPush(): Promise<void> {
    const { spreadsheetId, folderId } = await resolveWorkspace();
    const ops = await deps.outbox.pending();

    if (ops.length > 0) {
      // Feature B: reconcile with the remote before writing. doRefresh
      // early-returns if modifiedTime is unchanged (cheap), or pulls the remote
      // and re-aligns the cursor if it changed, so we never write over a stale view.
      // Like the ambient refresh(), a month rollover mid-session where the
      // current-month tab does not exist yet can make this refresh throw; that is
      // caught upstream (App.tsx sets lastSyncError) and self-heals at the next
      // login / ensurePeriodo.
      await doRefresh();

      // Explicit last-row check, ONLY when the cursor already points at the
      // current month. A cursor from another month is a rollover (not a
      // disparity) and must not block; an absent cursor was already populated by
      // the doRefresh above.
      const mesActual = mesDe(deps.now().toISOString());
      const cursorActual = await deps.local.getSyncCursor();
      if (cursorActual && cursorActual.mes === mesActual) {
        // Intentional TOCTOU re-check: this re-reads the current-month tab (distinct
        // from doRefresh's own read) to confirm the last row right before writing.
        const filasActuales = await deps.sheets.readTab(spreadsheetId, movimientosTab(mesActual));
        if (filasActuales.length !== cursorActual.lastRow) {
          throw new Error(
            `Disparidad de sincronización en ${mesActual}: el Sheet tiene ` +
              `${filasActuales.length} filas y el cursor esperaba ` +
              `${cursorActual.lastRow}. Reintenta en unos segundos.`,
          );
        }
      }
    }

    const linkedClients = new Set(await deps.local.getClientesConLink());
    const nowIso = deps.now().toISOString();

    // Clients whose movimientos were applied — snapshots regenerated below.
    // Accumulated across the loop so a mid-queue failure still flushes the
    // snapshots of clients whose movimientos were already applied + synced.
    const affectedClients = new Set<string>();

    // Memoize which Movimientos tabs already had their header guaranteed in
    // this pass. Fresh per flush so a tab recreated between flushes is
    // re-ensured on the next one.
    const ensuredMovimientos = new Set<string>();

    try {
      for (const op of ops) {
        const clienteAfectado = await applyOp(op, spreadsheetId, deps, ensuredMovimientos);
        if (clienteAfectado !== null) affectedClients.add(clienteAfectado);
        // Mark synced only after the op was applied to sheets.
        await deps.outbox.markSynced(op.id);
      }
    } finally {
      // Regenerate snapshots for linked clients that had movimiento changes,
      // even if the loop aborted mid-queue — the applied+synced clients above
      // must not be left with a stale public snapshot.
      for (const clienteId of affectedClients) {
        if (linkedClients.has(clienteId)) {
          await regenerateSnapshot(clienteId, folderId, deps, nowIso);
        }
      }
    }
  }

  async function doRefresh(): Promise<void> {
    const { spreadsheetId } = await resolveWorkspace();
    const cursor = await deps.local.getSyncCursor();
    const remoteModified = await deps.sheets.getModifiedTime(spreadsheetId);

    if (cursor && cursor.modifiedTime === remoteModified) {
      // Nothing changed — skip reads.
      return;
    }

    // Read and upsert all Clientes.
    const clienteRows = await deps.sheets.readTab(spreadsheetId, TABS.clientes);
    for (const row of clienteRows.slice(1)) {
      const cliente = filaACliente(row);
      if (cliente !== null) await deps.local.putCliente(cliente);
    }

    // Read and upsert all Mascotas.
    const mascotaRows = await deps.sheets.readTab(spreadsheetId, TABS.mascotas);
    for (const row of mascotaRows.slice(1)) {
      const mascota = filaAMascota(row);
      if (mascota !== null) await deps.local.putMascota(mascota);
    }

    // Read and upsert all Saldos_Iniciales so ensurePeriodo has opening data.
    const saldoRows = await deps.sheets.readTab(spreadsheetId, TABS.saldosIniciales);
    for (const row of saldoRows.slice(1)) {
      const saldo = filaASaldoInicial(row);
      if (saldo !== null) await deps.local.putSaldoInicial(saldo);
    }

    // Read current month movimientos, only rows beyond the stored lastRow cursor.
    const mes = mesDe(deps.now().toISOString());
    const tab = movimientosTab(mes);
    const movRows = await deps.sheets.readTab(spreadsheetId, tab);

    // lastRow is the 1-based spreadsheet row number of the last row we've
    // processed. Array index = rowNumber - 1, so the next row to read starts
    // at array index lastRow (i.e. movRows[lastRow]).
    //
    // When the month rolls over, the target tab is a new month's tab whose
    // rows start at array index 0, but the stored lastRow belongs to the
    // previous month. Reusing it would skip the new month's first rows, so we
    // reset to 0 whenever the cursor's month differs from the current month.
    const startArrayIdx = cursor && cursor.mes === mes ? cursor.lastRow : 0;
    const newRows = movRows.slice(startArrayIdx); // slice from next unread row

    for (const row of newRows) {
      const mov = filaAMovimiento(row);
      if (mov !== null) {
        await deps.local.putMovimiento(mov);
      }
    }

    // After reading, the cursor advances to the total number of rows in the
    // tab (1-based), which equals movRows.length.
    const lastRow = movRows.length;

    await deps.local.setSyncCursor({ modifiedTime: remoteModified, mes, lastRow });
  }

  async function doEnsurePeriodo(): Promise<{ folderId: string }> {
    const folderId = await deps.drive.ensureFolder();
    const year = deps.now().getUTCFullYear();

    // Detect whether the current year's spreadsheet already existed *before*
    // ensureWorkspace creates it — a fresh year triggers yearly rollover.
    const preExisting = await deps.sheets.findWorkspace(year, folderId);
    const { spreadsheetId } = await deps.sheets.ensureWorkspace(year, folderId);

    if (preExisting === null) {
      await rolloverFromPriorYear(year, folderId, spreadsheetId);
    }

    const mes = mesDe(deps.now().toISOString());

    // Ensure the current month Movimientos tab exists.
    const tab = movimientosTab(mes);
    const tabCreated = await deps.sheets.ensureTab(spreadsheetId, tab);
    if (tabCreated) {
      await deps.sheets.appendRows(spreadsheetId, tab, [[...HEADERS.movimientos]]);
    }

    // Write Saldos_Iniciales for the current month only if none exist yet.
    const existingSaldos = await deps.local.getSaldosIniciales();
    const alreadyHasMes = existingSaldos.some((s) => s.mes === mes);
    if (alreadyHasMes) return { folderId };

    const clientes = await deps.local.getClientes();
    const allMovimientos = await deps.local.getMovimientos();

    const rows: string[][] = clientes.map((cliente) => {
      const saldo = saldoInicialVigente(cliente.id, existingSaldos, allMovimientos, mes);
      return saldoInicialAFila({ mes, clienteId: cliente.id, horasIniciales: saldo });
    });

    if (rows.length > 0) {
      await deps.sheets.appendRows(spreadsheetId, TABS.saldosIniciales, rows);
    }

    return { folderId };
  }

  // Wipe every local store that is a projection of the Sheet (clientes,
  // mascotas, movimientos, saldos iniciales) plus the sync cursor, so the next
  // doRefresh re-reads the Sheet from scratch. Local-only state the Sheet cannot
  // restore — the public-link set (clientesConLink) and in-progress active
  // walks — is intentionally NOT cleared here; callers handle those per case.
  async function clearSheetDerivedLocal(): Promise<void> {
    await deps.local.clearClientes();
    await deps.local.clearMascotas();
    await deps.local.clearMovimientos();
    await deps.local.clearSaldosIniciales();
    await deps.local.clearSyncCursor();
  }

  return {
    // ── pushPending ─────────────────────────────────────────────────────────

    async pushPending() {
      if (pushInFlight) return pushInFlight;
      const work = (async () => {
        try {
          await doPush();
        } finally {
          pushInFlight = null;
        }
      })();
      pushInFlight = work;
      return work;
    },

    // ── refresh ─────────────────────────────────────────────────────────────

    async refresh() {
      if (refreshInFlight) return refreshInFlight;
      const work = (async () => {
        try {
          await doRefresh();
        } finally {
          refreshInFlight = null;
        }
      })();
      refreshInFlight = work;
      return work;
    },

    // ── ensurePeriodo ───────────────────────────────────────────────────────

    async ensurePeriodo() {
      return doEnsurePeriodo();
    },

    async rebuildForLogin({ push }) {
      if (push) {
        const { folderId } = await doEnsurePeriodo();
        await doPush();
        await clearSheetDerivedLocal();
        await doRefresh();
        return { folderId };
      }
      await deps.outbox.clear();
      await clearSheetDerivedLocal();
      deps.local.clearActiveWalks();
      const { folderId } = await doEnsurePeriodo();
      await doRefresh();
      return { folderId };
    },

    // ── rebuildFromSheet ──────────────────────────────────────────────────────
    // Manual recovery: treat the Sheet as authoritative. Flush pending local
    // changes FIRST so nothing is lost, then wipe ALL Sheet-derived local data
    // (clientes, mascotas, movimientos, saldos iniciales) + the sync cursor and
    // re-read the Sheet in full. This drops rows deleted directly in the Sheet,
    // which a plain refresh (upsert-only) would leave behind. Order is critical.
    //
    // Local-only state that the Sheet cannot restore is intentionally kept:
    // the public-link set (clientesConLink) and in-progress active walks.
    //
    // Calls the unguarded doPush/doRefresh bodies directly (not the coalescing
    // public methods): otherwise an ambient focus/visibility refresh in flight —
    // one that read the cursor BEFORE we cleared it — would be returned by the
    // guard, skipping the authoritative post-clear re-read this feature exists to
    // guarantee.
    async rebuildFromSheet() {
      await doPush();
      await clearSheetDerivedLocal();
      await doRefresh();
    },
  };
}
