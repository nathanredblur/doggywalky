// ── sync ──────────────────────────────────────────────────────────────────────
// Orchestrates push (outbox → sheets) and pull (sheets → local) sync, plus
// periodic rollover to ensure month/year structure exists.

import type { SheetClient } from "@/google/sheetsClient";
import type { DriveShare } from "@/google/driveShare";
import type { Operacion, Movimiento, SaldoInicial } from "@/domain/types";
import { TABS, movimientosTab } from "@/config";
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
  getSyncCursor: () => Promise<{ modifiedTime: string; lastRow: number } | undefined>;
  setSyncCursor: (c: { modifiedTime: string; lastRow: number }) => Promise<void>;
  getClientesConLink: () => Promise<string[]>;
  addClienteConLink: (id: string) => Promise<void>;
  getSaldosIniciales: () => Promise<SaldoInicial[]>;
  putSaldoInicial: (s: SaldoInicial) => Promise<void>;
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
  ensurePeriodo(): Promise<void>;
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
  const movimentos = await deps.local.getMovimientosPorMes(mes);
  const saldo = saldoInicialVigente(clienteId, saldosIniciales, movimentos, mes);
  const saldoFinal = saldoCliente(saldo, movimentos.filter((m) => m.clienteId === clienteId));
  const snapshot = construirSnapshot(cliente, saldoFinal, movimentos, nowIso);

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

    const primerMes = `${currentYear}-01`;
    const carried: string[][] = [];
    for (const row of clienteData) {
      const cliente = filaACliente(row);
      if (cliente === null) continue;
      // Evaluate at the first month of the new year so all prior-year saldo
      // bases are included; no prior movimientos are re-read (base already
      // reflects each month's opening), so degrade to the latest known base.
      const saldo = saldoInicialVigente(cliente.id, priorSaldos, [], primerMes);
      carried.push(
        saldoInicialAFila({ mes: primerMes, clienteId: cliente.id, horasIniciales: saldo }),
      );
    }
    if (carried.length > 0) {
      await deps.sheets.appendRows(newSpreadsheetId, TABS.saldosIniciales, carried);
    }
  }

  return {
    // ── pushPending ─────────────────────────────────────────────────────────

    async pushPending() {
      const { spreadsheetId, folderId } = await resolveWorkspace();
      const ops = await deps.outbox.pending();
      const linkedClients = new Set(await deps.local.getClientesConLink());
      const nowIso = deps.now().toISOString();

      // Track which clients had movimiento changes — regenerate snapshots after.
      const affectedClients = new Set<string>();

      for (const op of ops) {
        switch (op.tipo) {
          case "crear_cliente": {
            await deps.sheets.appendRows(spreadsheetId, TABS.clientes, [
              clienteAFila(op.payload),
            ]);
            break;
          }

          case "actualizar_cliente": {
            const rows = await deps.sheets.readTab(spreadsheetId, TABS.clientes);
            const rowIdx = findRowIndex(rows, op.payload.id);
            if (rowIdx !== null) {
              await deps.sheets.updateRow(
                spreadsheetId,
                TABS.clientes,
                rowIdx,
                clienteAFila(op.payload),
              );
            } else {
              await deps.sheets.appendRows(spreadsheetId, TABS.clientes, [
                clienteAFila(op.payload),
              ]);
            }
            break;
          }

          case "crear_mascota": {
            await deps.sheets.appendRows(spreadsheetId, TABS.mascotas, [
              mascotaAFila(op.payload),
            ]);
            break;
          }

          case "actualizar_mascota": {
            const rows = await deps.sheets.readTab(spreadsheetId, TABS.mascotas);
            const rowIdx = findRowIndex(rows, op.payload.id);
            if (rowIdx !== null) {
              await deps.sheets.updateRow(
                spreadsheetId,
                TABS.mascotas,
                rowIdx,
                mascotaAFila(op.payload),
              );
            } else {
              await deps.sheets.appendRows(spreadsheetId, TABS.mascotas, [
                mascotaAFila(op.payload),
              ]);
            }
            break;
          }

          case "agregar_movimiento": {
            const tab = movimientosTab(mesDe(op.payload.fechaHora));
            await deps.sheets.appendRows(spreadsheetId, tab, [
              movimientoAFila(op.payload),
            ]);
            affectedClients.add(op.payload.clienteId);
            break;
          }

          case "actualizar_movimiento": {
            const tab = movimientosTab(mesDe(op.payload.fechaHora));
            const rows = await deps.sheets.readTab(spreadsheetId, tab);
            const rowIdx = findRowIndex(rows, op.payload.id);
            if (rowIdx !== null) {
              await deps.sheets.updateRow(
                spreadsheetId,
                tab,
                rowIdx,
                movimientoAFila(op.payload),
              );
            } else {
              await deps.sheets.appendRows(spreadsheetId, tab, [
                movimientoAFila(op.payload),
              ]);
            }
            affectedClients.add(op.payload.clienteId);
            break;
          }
        }

        // Mark the operation as successfully synced before moving to the next.
        await deps.outbox.markSynced(op.id);
      }

      // Regenerate snapshots for linked clients that had movimiento changes.
      for (const clienteId of affectedClients) {
        if (linkedClients.has(clienteId)) {
          await regenerateSnapshot(clienteId, folderId, deps, nowIso);
        }
      }
    },

    // ── refresh ─────────────────────────────────────────────────────────────

    async refresh() {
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
      // When no cursor exists, we start from array index 1 (skip header at 0).
      const startArrayIdx = cursor ? cursor.lastRow : 0;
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

      await deps.local.setSyncCursor({ modifiedTime: remoteModified, lastRow });
    },

    // ── ensurePeriodo ───────────────────────────────────────────────────────

    async ensurePeriodo() {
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
      await deps.sheets.ensureTab(spreadsheetId, tab);

      // Write Saldos_Iniciales for the current month only if none exist yet.
      const existingSaldos = await deps.local.getSaldosIniciales();
      const alreadyHasMes = existingSaldos.some((s) => s.mes === mes);
      if (alreadyHasMes) return;

      const clientes = await deps.local.getClientes();
      const allMovimientos = await deps.local.getMovimientos();

      const rows: string[][] = clientes.map((cliente) => {
        const saldo = saldoInicialVigente(cliente.id, existingSaldos, allMovimientos, mes);
        return saldoInicialAFila({ mes, clienteId: cliente.id, horasIniciales: saldo });
      });

      if (rows.length > 0) {
        await deps.sheets.appendRows(spreadsheetId, TABS.saldosIniciales, rows);
      }
    },
  };
}
