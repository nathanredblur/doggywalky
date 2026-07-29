import { describe, it, expect, vi } from "vitest";
import { createSync, type SyncDeps } from "@/sync/sync";
import type { SheetClient } from "@/google/sheetsClient";
import type { DriveShare } from "@/google/driveShare";
import type { Operacion, Cliente, Mascota, Movimiento, SaldoInicial } from "@/domain/types";
import { TABS, HEADERS, movimientosTab } from "@/config";
import {
  clienteAFila,
  mascotaAFila,
  movimientoAFila,
  saldoInicialAFila,
} from "@/google/rowMapping";

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeCliente(overrides: Partial<Cliente> = {}): Cliente {
  return {
    id: "c1",
    nombre: "María López",
    activo: true,
    creadoEn: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeMascota(overrides: Partial<Mascota> = {}): Mascota {
  return {
    id: "m1",
    clienteId: "c1",
    nombre: "Toby",
    activa: true,
    creadoEn: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeMovimiento(overrides: Partial<Movimiento> = {}): Movimiento {
  return {
    id: "mov1",
    fechaHora: "2026-07-15T10:00:00Z",
    tipo: "horas_agregadas",
    clienteId: "c1",
    horas: 2,
    ...overrides,
  };
}

const SS_ID = "spreadsheet-id-1";
const FOLDER_ID = "folder-id-1";
const NOW = new Date("2026-07-20T09:00:00Z");

// ── Fake collaborators ────────────────────────────────────────────────────────

function makeFakeDeps(overrides: Partial<SyncDeps> = {}): SyncDeps {
  const sheets: SheetClient = {
    ensureWorkspace: vi.fn().mockResolvedValue({ spreadsheetId: SS_ID }),
    // Default: current year already exists → no yearly rollover.
    findWorkspace: vi.fn().mockResolvedValue(SS_ID),
    appendRows: vi.fn().mockResolvedValue(undefined),
    updateRow: vi.fn().mockResolvedValue(undefined),
    readTab: vi.fn().mockResolvedValue([]),
    getModifiedTime: vi.fn().mockResolvedValue("2026-07-20T09:00:00Z"),
    ensureTab: vi.fn().mockResolvedValue(false),
  };

  const drive: DriveShare = {
    ensureFolder: vi.fn().mockResolvedValue(FOLDER_ID),
    upsertClientSnapshot: vi.fn().mockResolvedValue({ fileId: "file-1" }),
    getShareLink: vi.fn().mockResolvedValue("https://example.com/cliente/file-1"),
  };

  const outbox = {
    pending: vi.fn().mockResolvedValue([]),
    markSynced: vi.fn().mockResolvedValue(undefined),
    clear: vi.fn().mockResolvedValue(undefined),
  };

  const local = {
    putCliente: vi.fn().mockResolvedValue(undefined),
    getCliente: vi.fn().mockResolvedValue(undefined),
    getClientes: vi.fn().mockResolvedValue([]),
    putMascota: vi.fn().mockResolvedValue(undefined),
    getMascotas: vi.fn().mockResolvedValue([]),
    putMovimiento: vi.fn().mockResolvedValue(undefined),
    getMovimientos: vi.fn().mockResolvedValue([]),
    getMovimientosPorMes: vi.fn().mockResolvedValue([]),
    getSyncCursor: vi.fn().mockResolvedValue(undefined),
    setSyncCursor: vi.fn().mockResolvedValue(undefined),
    getClientesConLink: vi.fn().mockResolvedValue([]),
    addClienteConLink: vi.fn().mockResolvedValue(undefined),
    getSaldosIniciales: vi.fn().mockResolvedValue([]),
    putSaldoInicial: vi.fn().mockResolvedValue(undefined),
    clearClientes: vi.fn().mockResolvedValue(undefined),
    clearMascotas: vi.fn().mockResolvedValue(undefined),
    clearMovimientos: vi.fn().mockResolvedValue(undefined),
    clearSaldosIniciales: vi.fn().mockResolvedValue(undefined),
    clearSyncCursor: vi.fn().mockResolvedValue(undefined),
    clearActiveWalks: vi.fn(),
  };

  return {
    sheets,
    drive,
    outbox,
    local,
    now: () => NOW,
    dispositivo: "test-device",
    ...overrides,
  };
}

// ── pushPending ───────────────────────────────────────────────────────────────

describe("pushPending – crear_cliente", () => {
  it("appends a row to Clientes tab and marks op synced", async () => {
    const cliente = makeCliente();
    const op: Operacion = { id: "op1", tipo: "crear_cliente", payload: cliente };

    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue([op]);

    const sync = createSync(deps);
    await sync.pushPending();

    expect(deps.sheets.appendRows).toHaveBeenCalledWith(
      SS_ID,
      TABS.clientes,
      [clienteAFila(cliente)],
    );
    expect(deps.outbox.markSynced).toHaveBeenCalledWith("op1");
  });
});

describe("pushPending – actualizar_cliente", () => {
  it("reads Clientes tab, finds row by id, updates that row (1-based, +1 for header)", async () => {
    const cliente = makeCliente({ id: "c2", nombre: "Updated Name" });
    const op: Operacion = { id: "op2", tipo: "actualizar_cliente", payload: cliente };

    const headerRow = ["id", "nombre", "telefono", "notas", "activo", "creado_en"];
    const row1 = ["c1", "María", "", "", "TRUE", "2026-01-01T00:00:00Z"];
    const row2 = ["c2", "Old Name", "", "", "TRUE", "2026-01-01T00:00:00Z"];

    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue([op]);
    (deps.sheets.readTab as ReturnType<typeof vi.fn>).mockResolvedValue([headerRow, row1, row2]);

    const sync = createSync(deps);
    await sync.pushPending();

    // row2 is at index 2 in the array (0-based), which is spreadsheet row 3 (1-based)
    expect(deps.sheets.updateRow).toHaveBeenCalledWith(
      SS_ID,
      TABS.clientes,
      3,
      clienteAFila(cliente),
    );
    expect(deps.outbox.markSynced).toHaveBeenCalledWith("op2");
  });

  it("falls back to appendRows if id not found in existing rows", async () => {
    const cliente = makeCliente({ id: "c-new" });
    const op: Operacion = { id: "op3", tipo: "actualizar_cliente", payload: cliente };

    const headerRow = ["id", "nombre", "telefono", "notas", "activo", "creado_en"];

    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue([op]);
    (deps.sheets.readTab as ReturnType<typeof vi.fn>).mockResolvedValue([headerRow]);

    const sync = createSync(deps);
    await sync.pushPending();

    expect(deps.sheets.updateRow).not.toHaveBeenCalled();
    expect(deps.sheets.appendRows).toHaveBeenCalledWith(
      SS_ID,
      TABS.clientes,
      [clienteAFila(cliente)],
    );
    expect(deps.outbox.markSynced).toHaveBeenCalledWith("op3");
  });
});

describe("pushPending – crear_mascota / actualizar_mascota", () => {
  it("appends a row to Mascotas tab for crear_mascota", async () => {
    const mascota = makeMascota();
    const op: Operacion = { id: "op4", tipo: "crear_mascota", payload: mascota };

    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue([op]);

    const sync = createSync(deps);
    await sync.pushPending();

    expect(deps.sheets.appendRows).toHaveBeenCalledWith(
      SS_ID,
      TABS.mascotas,
      [mascotaAFila(mascota)],
    );
    expect(deps.outbox.markSynced).toHaveBeenCalledWith("op4");
  });

  it("reads Mascotas tab and updates row for actualizar_mascota", async () => {
    const mascota = makeMascota({ id: "m2", nombre: "Rex" });
    const op: Operacion = { id: "op5", tipo: "actualizar_mascota", payload: mascota };

    const headerRow = ["id", "cliente_id", "nombre", "notas", "activa", "creado_en"];
    const row1 = ["m1", "c1", "Toby", "", "TRUE", "2026-01-01T00:00:00Z"];
    const row2 = ["m2", "c1", "Rex-Old", "", "TRUE", "2026-01-01T00:00:00Z"];

    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue([op]);
    (deps.sheets.readTab as ReturnType<typeof vi.fn>).mockResolvedValue([headerRow, row1, row2]);

    const sync = createSync(deps);
    await sync.pushPending();

    expect(deps.sheets.updateRow).toHaveBeenCalledWith(
      SS_ID,
      TABS.mascotas,
      3,
      mascotaAFila(mascota),
    );
    expect(deps.outbox.markSynced).toHaveBeenCalledWith("op5");
  });
});

describe("pushPending – agregar_movimiento", () => {
  it("appends to the correct month tab", async () => {
    const mov = makeMovimiento({ fechaHora: "2026-07-15T10:00:00Z" });
    const op: Operacion = { id: "op6", tipo: "agregar_movimiento", payload: mov };

    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue([op]);

    const sync = createSync(deps);
    await sync.pushPending();

    const expectedTab = movimientosTab("2026-07");
    expect(deps.sheets.appendRows).toHaveBeenCalledWith(
      SS_ID,
      expectedTab,
      [movimientoAFila(mov)],
    );
    expect(deps.outbox.markSynced).toHaveBeenCalledWith("op6");
  });
});

describe("pushPending – actualizar_movimiento", () => {
  it("reads the month tab, finds row by id, updates it", async () => {
    const mov = makeMovimiento({ id: "mov2", horas: 3 });
    const op: Operacion = { id: "op7", tipo: "actualizar_movimiento", payload: mov };

    const tab = movimientosTab("2026-07");
    const headerRow = ["id", "fecha_hora", "tipo", "cliente_id", "mascota_id", "inicio", "fin", "horas", "detalle", "dispositivo"];
    const row1 = ["mov1", "2026-07-15T09:00:00Z", "horas_agregadas", "c1", "", "", "", "1", "", ""];
    const row2 = ["mov2", "2026-07-15T10:00:00Z", "horas_agregadas", "c1", "", "", "", "2", "", ""];

    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue([op]);
    (deps.sheets.readTab as ReturnType<typeof vi.fn>)
      .mockImplementation((_, t) => t === tab ? Promise.resolve([headerRow, row1, row2]) : Promise.resolve([]));

    const sync = createSync(deps);
    await sync.pushPending();

    expect(deps.sheets.updateRow).toHaveBeenCalledWith(
      SS_ID,
      tab,
      3,
      movimientoAFila(mov),
    );
    expect(deps.outbox.markSynced).toHaveBeenCalledWith("op7");
  });
});

describe("pushPending – snapshot regeneration", () => {
  it("regenerates snapshot after agregar_movimiento only for linked clients", async () => {
    const mov = makeMovimiento({ clienteId: "c1" });
    const op: Operacion = { id: "op8", tipo: "agregar_movimiento", payload: mov };
    const cliente = makeCliente({ id: "c1" });

    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue([op]);
    // c1 has a public link, c2 does not
    (deps.local.getClientesConLink as ReturnType<typeof vi.fn>).mockResolvedValue(["c1"]);
    (deps.local.getCliente as ReturnType<typeof vi.fn>).mockResolvedValue(cliente);
    (deps.local.getMovimientosPorMes as ReturnType<typeof vi.fn>).mockResolvedValue([mov]);
    (deps.local.getSaldosIniciales as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    const sync = createSync(deps);
    await sync.pushPending();

    expect(deps.drive.upsertClientSnapshot).toHaveBeenCalledWith(
      "c1",
      FOLDER_ID,
      expect.objectContaining({ nombre: "María López" }),
    );
  });

  it("incluye el nombre de la mascota en el snapshot del paseo", async () => {
    const mov = makeMovimiento({
      clienteId: "c1",
      tipo: "paseo",
      horas: -1,
      mascotaId: "m1",
    });
    const op: Operacion = { id: "op8b", tipo: "agregar_movimiento", payload: mov };
    const cliente = makeCliente({ id: "c1" });
    const mascota = makeMascota({ id: "m1", clienteId: "c1", nombre: "Toby" });

    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue([op]);
    (deps.local.getClientesConLink as ReturnType<typeof vi.fn>).mockResolvedValue(["c1"]);
    (deps.local.getCliente as ReturnType<typeof vi.fn>).mockResolvedValue(cliente);
    (deps.local.getMovimientosPorMes as ReturnType<typeof vi.fn>).mockResolvedValue([mov]);
    (deps.local.getSaldosIniciales as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    (deps.local.getMascotas as ReturnType<typeof vi.fn>).mockResolvedValue([mascota]);

    const sync = createSync(deps);
    await sync.pushPending();

    expect(deps.drive.upsertClientSnapshot).toHaveBeenCalledWith(
      "c1",
      FOLDER_ID,
      expect.objectContaining({
        movimientosRecientes: [expect.objectContaining({ mascotaNombre: "Toby" })],
      }),
    );
  });

  it("does NOT regenerate snapshot for unlinked clients", async () => {
    const mov = makeMovimiento({ clienteId: "c2" });
    const op: Operacion = { id: "op9", tipo: "agregar_movimiento", payload: mov };

    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue([op]);
    // Only c1 is linked — c2 is not
    (deps.local.getClientesConLink as ReturnType<typeof vi.fn>).mockResolvedValue(["c1"]);

    const sync = createSync(deps);
    await sync.pushPending();

    expect(deps.drive.upsertClientSnapshot).not.toHaveBeenCalled();
  });

  it("regenerates snapshot after actualizar_movimiento for linked client", async () => {
    const mov = makeMovimiento({ clienteId: "c1" });
    const op: Operacion = { id: "op10", tipo: "actualizar_movimiento", payload: mov };
    const cliente = makeCliente({ id: "c1" });

    const tab = movimientosTab("2026-07");
    const headerRow = ["id", "fecha_hora", "tipo", "cliente_id", "mascota_id", "inicio", "fin", "horas", "detalle", "dispositivo"];
    const row1 = ["mov1", "2026-07-15T10:00:00Z", "horas_agregadas", "c1", "", "", "", "2", "", ""];

    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue([op]);
    (deps.sheets.readTab as ReturnType<typeof vi.fn>)
      .mockImplementation((_, t) => t === tab ? Promise.resolve([headerRow, row1]) : Promise.resolve([]));
    (deps.local.getClientesConLink as ReturnType<typeof vi.fn>).mockResolvedValue(["c1"]);
    (deps.local.getCliente as ReturnType<typeof vi.fn>).mockResolvedValue(cliente);
    (deps.local.getMovimientosPorMes as ReturnType<typeof vi.fn>).mockResolvedValue([mov]);
    (deps.local.getSaldosIniciales as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    const sync = createSync(deps);
    await sync.pushPending();

    expect(deps.drive.upsertClientSnapshot).toHaveBeenCalledWith(
      "c1",
      FOLDER_ID,
      expect.objectContaining({ nombre: "María López" }),
    );
  });
});

describe("pushPending – operations applied in FIFO order", () => {
  it("processes ops in order and marks each synced", async () => {
    const c1 = makeCliente({ id: "c1", nombre: "First" });
    const c2 = makeCliente({ id: "c2", nombre: "Second" });

    const ops: Operacion[] = [
      { id: "op-a", tipo: "crear_cliente", payload: c1 },
      { id: "op-b", tipo: "crear_cliente", payload: c2 },
    ];

    const callOrder: string[] = [];

    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue(ops);
    (deps.sheets.appendRows as ReturnType<typeof vi.fn>).mockImplementation((_sid, _tab, rows) => {
      callOrder.push((rows[0] as string[])[0] as string);
      return Promise.resolve();
    });

    const sync = createSync(deps);
    await sync.pushPending();

    expect(callOrder).toEqual(["c1", "c2"]);
    expect(deps.outbox.markSynced).toHaveBeenNthCalledWith(1, "op-a");
    expect(deps.outbox.markSynced).toHaveBeenNthCalledWith(2, "op-b");
  });
});

describe("pushPending – network error stops processing", () => {
  it("stops on first network failure, does not markSynced for failed or remaining ops", async () => {
    const c1 = makeCliente({ id: "c1" });
    const c2 = makeCliente({ id: "c2" });

    const ops: Operacion[] = [
      { id: "op-ok", tipo: "crear_cliente", payload: c1 },
      { id: "op-fail", tipo: "crear_cliente", payload: c2 },
      { id: "op-pending", tipo: "crear_cliente", payload: makeCliente({ id: "c3" }) },
    ];

    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue(ops);
    (deps.sheets.appendRows as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce(undefined)                     // op-ok succeeds
      .mockRejectedValueOnce(new Error("Network error"));   // op-fail fails

    const sync = createSync(deps);
    await expect(sync.pushPending()).rejects.toThrow("Network error");

    // Only op-ok was successfully synced
    expect(deps.outbox.markSynced).toHaveBeenCalledWith("op-ok");
    expect(deps.outbox.markSynced).not.toHaveBeenCalledWith("op-fail");
    expect(deps.outbox.markSynced).not.toHaveBeenCalledWith("op-pending");
  });

  it("regenerates snapshot for an already-applied linked client even when a later op fails", async () => {
    const cliente = makeCliente({ id: "c1" });
    const movOk = makeMovimiento({ id: "mov-ok", clienteId: "c1" });

    const ops: Operacion[] = [
      // Applied successfully → its snapshot must be regenerated in finally.
      { id: "op-mov", tipo: "agregar_movimiento", payload: movOk },
      // Fails, halting the queue.
      { id: "op-fail", tipo: "crear_cliente", payload: makeCliente({ id: "c2" }) },
      { id: "op-pending", tipo: "crear_cliente", payload: makeCliente({ id: "c3" }) },
    ];

    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue(ops);
    (deps.local.getClientesConLink as ReturnType<typeof vi.fn>).mockResolvedValue(["c1"]);
    (deps.local.getCliente as ReturnType<typeof vi.fn>).mockResolvedValue(cliente);
    (deps.local.getMovimientosPorMes as ReturnType<typeof vi.fn>).mockResolvedValue([movOk]);
    (deps.local.getSaldosIniciales as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    // The Movimientos tab already carries its header, so no header append runs
    // for the movimiento op — keeping the appendRows sequence below intact.
    (deps.sheets.readTab as ReturnType<typeof vi.fn>).mockResolvedValue([[...HEADERS.movimientos]]);

    // First appendRows (the movimiento) succeeds; the crear_cliente fails.
    (deps.sheets.appendRows as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("Network error"));

    const sync = createSync(deps);
    await expect(sync.pushPending()).rejects.toThrow("Network error");

    // The applied movimiento was synced; its client's snapshot regenerated.
    expect(deps.outbox.markSynced).toHaveBeenCalledWith("op-mov");
    expect(deps.drive.upsertClientSnapshot).toHaveBeenCalledWith(
      "c1",
      FOLDER_ID,
      expect.objectContaining({ nombre: "María López" }),
    );

    // Remaining ops stay queued.
    expect(deps.outbox.markSynced).not.toHaveBeenCalledWith("op-fail");
    expect(deps.outbox.markSynced).not.toHaveBeenCalledWith("op-pending");
  });
});

// ── doPush disparity guard (Feature B) ─────────────────────────────────────────

describe("doPush disparity guard (Feature B)", () => {
  it("reconcilia (doRefresh) antes de aplicar ops cuando el Sheet cambió", async () => {
    const cliente = makeCliente();
    const op: Operacion = { id: "op-a", tipo: "crear_cliente", payload: cliente };
    const monthTab = movimientosTab("2026-07");

    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue([op]);
    // cursor.modifiedTime distinto del remoto → doRefresh baja tabs antes de escribir.
    (deps.local.getSyncCursor as ReturnType<typeof vi.fn>).mockResolvedValue({
      modifiedTime: "2026-07-01T00:00:00Z",
      mes: "2026-07",
      lastRow: 1,
    });
    (deps.sheets.getModifiedTime as ReturnType<typeof vi.fn>).mockResolvedValue(
      "2026-07-20T09:00:00Z",
    );
    // El tab del mes tiene exactamente lastRow (1) filas → el chequeo cuadra, no lanza.
    (deps.sheets.readTab as ReturnType<typeof vi.fn>).mockImplementation((_sid, tab) =>
      tab === monthTab ? Promise.resolve([[...HEADERS.movimientos]]) : Promise.resolve([]),
    );

    const sync = createSync(deps);
    await sync.pushPending();

    // readTab de Clientes (parte del refresh) ocurre ANTES del appendRows del op.
    const readCalls = (deps.sheets.readTab as ReturnType<typeof vi.fn>).mock.calls;
    const readOrders = (deps.sheets.readTab as ReturnType<typeof vi.fn>).mock.invocationCallOrder;
    const clientesIdx = readCalls.findIndex(([, tab]) => tab === TABS.clientes);
    expect(clientesIdx).toBeGreaterThanOrEqual(0);
    const appendOrder = (deps.sheets.appendRows as ReturnType<typeof vi.fn>).mock
      .invocationCallOrder[0]!;
    expect(readOrders[clientesIdx]!).toBeLessThan(appendOrder);
    expect(deps.outbox.markSynced).toHaveBeenCalledWith("op-a");
  });

  it("no reconcilia de más cuando modifiedTime coincide", async () => {
    const cliente = makeCliente();
    const op: Operacion = { id: "op-b", tipo: "crear_cliente", payload: cliente };
    const monthTab = movimientosTab("2026-07");

    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue([op]);
    // cursor.modifiedTime === remoto → doRefresh early-return; igual verifica la última fila.
    (deps.local.getSyncCursor as ReturnType<typeof vi.fn>).mockResolvedValue({
      modifiedTime: "2026-07-20T09:00:00Z",
      mes: "2026-07",
      lastRow: 1,
    });
    (deps.sheets.getModifiedTime as ReturnType<typeof vi.fn>).mockResolvedValue(
      "2026-07-20T09:00:00Z",
    );
    (deps.sheets.readTab as ReturnType<typeof vi.fn>).mockImplementation((_sid, tab) =>
      tab === monthTab ? Promise.resolve([[...HEADERS.movimientos]]) : Promise.resolve([]),
    );

    const sync = createSync(deps);
    await sync.pushPending();

    // doRefresh hizo early-return: no leyó Clientes/Mascotas/Saldos.
    expect(deps.sheets.readTab).not.toHaveBeenCalledWith(SS_ID, TABS.clientes);
    // Pero el guard SÍ verificó el tab del mes actual.
    expect(deps.sheets.readTab).toHaveBeenCalledWith(SS_ID, monthTab);
    expect(deps.outbox.markSynced).toHaveBeenCalledWith("op-b");
  });

  it("lanza y NO marca synced si la última fila no cuadra tras refrescar", async () => {
    const cliente = makeCliente();
    const op: Operacion = { id: "op-c", tipo: "crear_cliente", payload: cliente };
    const monthTab = movimientosTab("2026-07");

    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue([op]);
    (deps.local.getSyncCursor as ReturnType<typeof vi.fn>).mockResolvedValue({
      modifiedTime: "2026-07-20T09:00:00Z",
      mes: "2026-07",
      lastRow: 2,
    });
    (deps.sheets.getModifiedTime as ReturnType<typeof vi.fn>).mockResolvedValue(
      "2026-07-20T09:00:00Z",
    );
    // Tras refresh, el tab del mes tiene más filas que cursor.lastRow → disparidad → throw.
    (deps.sheets.readTab as ReturnType<typeof vi.fn>).mockImplementation((_sid, tab) =>
      tab === monthTab
        ? Promise.resolve([[...HEADERS.movimientos], ["r1"], ["r2"], ["r3"]])
        : Promise.resolve([]),
    );

    const sync = createSync(deps);
    await expect(sync.pushPending()).rejects.toThrow(/Disparidad de sincronización/);

    expect(deps.outbox.markSynced).not.toHaveBeenCalled();
  });

  it("NO lanza al primer push de un mes nuevo (cursor.mes es el mes anterior)", async () => {
    const cliente = makeCliente();
    const op: Operacion = { id: "op-d", tipo: "crear_cliente", payload: cliente };
    const monthTab = movimientosTab("2026-07");

    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue([op]);
    // cursor.mes = mes previo, modifiedTime coincide → doRefresh early-return y el
    // chequeo de fila se OMITE porque cursor.mes !== mesActual (es rollover).
    (deps.local.getSyncCursor as ReturnType<typeof vi.fn>).mockResolvedValue({
      modifiedTime: "2026-07-20T09:00:00Z",
      mes: "2026-06",
      lastRow: 10,
    });
    (deps.sheets.getModifiedTime as ReturnType<typeof vi.fn>).mockResolvedValue(
      "2026-07-20T09:00:00Z",
    );

    const sync = createSync(deps);
    await sync.pushPending();

    // No throw; el op se aplica y se marca synced.
    expect(deps.sheets.appendRows).toHaveBeenCalledWith(SS_ID, TABS.clientes, [
      clienteAFila(cliente),
    ]);
    expect(deps.outbox.markSynced).toHaveBeenCalledWith("op-d");
    // El tab del mes nunca se leyó para verificar (chequeo omitido por rollover).
    expect(deps.sheets.readTab).not.toHaveBeenCalledWith(SS_ID, monthTab);
  });
});

// ── rebuildForLogin (Feature A) ────────────────────────────────────────────────

describe("rebuildForLogin (Feature A)", () => {
  it("push:true — ensurePeriodo corre antes que cualquier resolución de workspace (rollover intacto)", async () => {
    const deps = makeFakeDeps();
    // Año nuevo sin hoja: findWorkspace(year) null → rollover corre; sin año previo.
    (deps.sheets.findWorkspace as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    (deps.local.getSyncCursor as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);

    const sync = createSync(deps);
    await sync.rebuildForLogin({ push: true });

    // findWorkspace(year) se consulta ANTES de crear la hoja (detección de rollover),
    // y el ensureWorkspace disparado por ensurePeriodo ocurre antes del primer
    // readTab de doRefresh (sin año previo el rollover no lee tabs).
    const findWsOrder = (deps.sheets.findWorkspace as ReturnType<typeof vi.fn>).mock
      .invocationCallOrder[0]!;
    const ensureWsOrder = (deps.sheets.ensureWorkspace as ReturnType<typeof vi.fn>).mock
      .invocationCallOrder[0]!;
    const firstReadOrder = (deps.sheets.readTab as ReturnType<typeof vi.fn>).mock
      .invocationCallOrder[0]!;
    expect(findWsOrder).toBeLessThan(ensureWsOrder);
    expect(ensureWsOrder).toBeLessThan(firstReadOrder);
  });

  it("push:true — sube pendientes, limpia local y re-lee", async () => {
    const op: Operacion = { id: "op-p", tipo: "crear_cliente", payload: makeCliente() };

    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue([op]);
    (deps.local.getSyncCursor as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);

    const sync = createSync(deps);
    await sync.rebuildForLogin({ push: true });

    // Push aplicó la op pendiente.
    expect(deps.outbox.pending).toHaveBeenCalled();
    expect(deps.outbox.markSynced).toHaveBeenCalledWith("op-p");
    // Limpieza local + cursor.
    expect(deps.local.clearClientes).toHaveBeenCalledTimes(1);
    expect(deps.local.clearMascotas).toHaveBeenCalledTimes(1);
    expect(deps.local.clearMovimientos).toHaveBeenCalledTimes(1);
    expect(deps.local.clearSaldosIniciales).toHaveBeenCalledTimes(1);
    expect(deps.local.clearSyncCursor).toHaveBeenCalledTimes(1);
    // doRefresh re-leyó tabs.
    expect(deps.sheets.readTab).toHaveBeenCalledWith(SS_ID, TABS.clientes);
    // push:true NO limpia outbox ni paseos activos.
    expect(deps.outbox.clear).not.toHaveBeenCalled();
    expect(deps.local.clearActiveWalks).not.toHaveBeenCalled();
  });

  it("push:false — NO llama doPush, limpia local+outbox+paseos activos y re-lee", async () => {
    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue([
      { id: "op-x", tipo: "crear_cliente", payload: makeCliente() },
    ]);
    (deps.local.getSyncCursor as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);

    const sync = createSync(deps);
    await sync.rebuildForLogin({ push: false });

    // Sin push: no se consulta pending ni se marca synced.
    expect(deps.outbox.pending).not.toHaveBeenCalled();
    expect(deps.outbox.markSynced).not.toHaveBeenCalled();
    // Sí limpia outbox y paseos activos.
    expect(deps.outbox.clear).toHaveBeenCalledTimes(1);
    expect(deps.local.clearActiveWalks).toHaveBeenCalledTimes(1);
    // Limpieza local + cursor.
    expect(deps.local.clearClientes).toHaveBeenCalledTimes(1);
    expect(deps.local.clearMascotas).toHaveBeenCalledTimes(1);
    expect(deps.local.clearMovimientos).toHaveBeenCalledTimes(1);
    expect(deps.local.clearSaldosIniciales).toHaveBeenCalledTimes(1);
    expect(deps.local.clearSyncCursor).toHaveBeenCalledTimes(1);
    // doRefresh re-leyó tabs.
    expect(deps.sheets.readTab).toHaveBeenCalledWith(SS_ID, TABS.clientes);
  });

  it("devuelve el folderId de ensurePeriodo", async () => {
    const deps = makeFakeDeps();
    (deps.local.getSyncCursor as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);

    const sync = createSync(deps);
    const result = await sync.rebuildForLogin({ push: true });

    expect(result.folderId).toBe(FOLDER_ID);
  });
});

// ── refresh ───────────────────────────────────────────────────────────────────

describe("refresh – unchanged modifiedTime", () => {
  it("does not call readTab when modifiedTime is unchanged", async () => {
    const deps = makeFakeDeps();
    (deps.local.getSyncCursor as ReturnType<typeof vi.fn>).mockResolvedValue({
      modifiedTime: "2026-07-20T09:00:00Z",
      mes: "2026-07",
      lastRow: 2,
    });
    (deps.sheets.getModifiedTime as ReturnType<typeof vi.fn>).mockResolvedValue(
      "2026-07-20T09:00:00Z",
    );

    const sync = createSync(deps);
    await sync.refresh();

    expect(deps.sheets.readTab).not.toHaveBeenCalled();
    expect(deps.local.setSyncCursor).not.toHaveBeenCalled();
  });

  it("does not wedge: a later refresh still reads once modifiedTime changes", async () => {
    const deps = makeFakeDeps();
    (deps.local.getSyncCursor as ReturnType<typeof vi.fn>).mockResolvedValue({
      modifiedTime: "2026-07-20T09:00:00Z",
      mes: "2026-07",
      lastRow: 2,
    });
    // First refresh: unchanged → early return. Second: changed → must do work.
    (deps.sheets.getModifiedTime as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce("2026-07-20T09:00:00Z")
      .mockResolvedValueOnce("2026-07-21T09:00:00Z");

    const sync = createSync(deps);
    await sync.refresh();
    expect(deps.sheets.readTab).not.toHaveBeenCalled();

    await sync.refresh();
    expect(deps.sheets.readTab).toHaveBeenCalledWith(SS_ID, TABS.clientes);
  });
});

describe("refresh – changed modifiedTime", () => {
  it("reads Clientes, Mascotas, and new movimiento rows, then advances cursor", async () => {
    const headerClientes = ["id", "nombre", "telefono", "notas", "activo", "creado_en"];
    const clienteRow = ["c1", "María", "", "", "TRUE", "2026-01-01T00:00:00Z"];

    const headerMascotas = ["id", "cliente_id", "nombre", "notas", "activa", "creado_en"];
    const mascotaRow = ["m1", "c1", "Toby", "", "TRUE", "2026-01-01T00:00:00Z"];

    const headerMovs = ["id", "fecha_hora", "tipo", "cliente_id", "mascota_id", "inicio", "fin", "horas", "detalle", "dispositivo"];
    const movRow1 = ["mov1", "2026-07-15T10:00:00Z", "horas_agregadas", "c1", "", "", "", "2", "", ""];
    const movRow2 = ["mov2", "2026-07-16T10:00:00Z", "horas_agregadas", "c1", "", "", "", "1", "", ""];

    const headerSaldos = ["mes", "cliente_id", "horas_iniciales"];
    const saldoRow = ["2026-07", "c1", "5"];

    const deps = makeFakeDeps();
    // No previous cursor → starts from scratch
    (deps.local.getSyncCursor as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);
    (deps.sheets.getModifiedTime as ReturnType<typeof vi.fn>).mockResolvedValue(
      "2026-07-20T10:00:00Z",
    );

    const currentMonthTab = movimientosTab("2026-07");
    (deps.sheets.readTab as ReturnType<typeof vi.fn>).mockImplementation((_sid, tab) => {
      if (tab === TABS.clientes) return Promise.resolve([headerClientes, clienteRow]);
      if (tab === TABS.mascotas) return Promise.resolve([headerMascotas, mascotaRow]);
      if (tab === TABS.saldosIniciales) return Promise.resolve([headerSaldos, saldoRow]);
      if (tab === currentMonthTab) return Promise.resolve([headerMovs, movRow1, movRow2]);
      return Promise.resolve([]);
    });

    const sync = createSync(deps);
    await sync.refresh();

    expect(deps.local.putCliente).toHaveBeenCalledWith(
      expect.objectContaining({ id: "c1", nombre: "María" }),
    );
    expect(deps.local.putMascota).toHaveBeenCalledWith(
      expect.objectContaining({ id: "m1", nombre: "Toby" }),
    );
    expect(deps.local.putSaldoInicial).toHaveBeenCalledWith(
      { mes: "2026-07", clienteId: "c1", horasIniciales: 5 },
    );
    expect(deps.local.putMovimiento).toHaveBeenCalledTimes(2);
    expect(deps.local.setSyncCursor).toHaveBeenCalledWith(
      expect.objectContaining({ modifiedTime: "2026-07-20T10:00:00Z" }),
    );
  });

  it("reads only new movimiento rows beyond lastRow cursor (no duplicates)", async () => {
    const headerMovs = ["id", "fecha_hora", "tipo", "cliente_id", "mascota_id", "inicio", "fin", "horas", "detalle", "dispositivo"];
    const movRow1 = ["mov1", "2026-07-15T10:00:00Z", "horas_agregadas", "c1", "", "", "", "2", "", ""];
    const movRow2 = ["mov2", "2026-07-16T10:00:00Z", "horas_agregadas", "c1", "", "", "", "1", "", ""];

    const currentMonthTab = movimientosTab("2026-07");

    const deps = makeFakeDeps();
    // lastRow=2 means we've seen header + row1 already (header is row 1, mov1 is row 2)
    (deps.local.getSyncCursor as ReturnType<typeof vi.fn>).mockResolvedValue({
      modifiedTime: "2026-07-19T00:00:00Z",
      mes: "2026-07",
      lastRow: 2,
    });
    (deps.sheets.getModifiedTime as ReturnType<typeof vi.fn>).mockResolvedValue(
      "2026-07-20T10:00:00Z",
    );
    (deps.sheets.readTab as ReturnType<typeof vi.fn>).mockImplementation((_sid, tab) => {
      if (tab === TABS.clientes) return Promise.resolve([]);
      if (tab === TABS.mascotas) return Promise.resolve([]);
      if (tab === currentMonthTab) return Promise.resolve([headerMovs, movRow1, movRow2]);
      return Promise.resolve([]);
    });

    const sync = createSync(deps);
    await sync.refresh();

    // Only movRow2 should be processed (lastRow was 2, so only rows at index > 2)
    expect(deps.local.putMovimiento).toHaveBeenCalledTimes(1);
    expect(deps.local.putMovimiento).toHaveBeenCalledWith(
      expect.objectContaining({ id: "mov2" }),
    );
    expect(deps.local.setSyncCursor).toHaveBeenCalledWith(
      expect.objectContaining({ mes: "2026-07", lastRow: 3, modifiedTime: "2026-07-20T10:00:00Z" }),
    );
  });

  it("reads new month rows from the beginning when the cursor month differs", async () => {
    const headerMovs = ["id", "fecha_hora", "tipo", "cliente_id", "mascota_id", "inicio", "fin", "horas", "detalle", "dispositivo"];
    const augRow1 = ["aug1", "2026-08-01T10:00:00Z", "horas_agregadas", "c1", "", "", "", "3", "", ""];
    const augRow2 = ["aug2", "2026-08-05T10:00:00Z", "horas_agregadas", "c1", "", "", "", "2", "", ""];

    const NOW_AUGUST = new Date("2026-08-10T09:00:00Z");
    const augustTab = movimientosTab("2026-08");

    const deps = makeFakeDeps({ now: () => NOW_AUGUST });
    // Prior cursor is for July with lastRow=5 — must NOT skip August's first rows.
    (deps.local.getSyncCursor as ReturnType<typeof vi.fn>).mockResolvedValue({
      modifiedTime: "2026-07-31T23:59:00Z",
      mes: "2026-07",
      lastRow: 5,
    });
    (deps.sheets.getModifiedTime as ReturnType<typeof vi.fn>).mockResolvedValue(
      "2026-08-10T09:00:00Z",
    );
    (deps.sheets.readTab as ReturnType<typeof vi.fn>).mockImplementation((_sid, tab) => {
      if (tab === TABS.clientes) return Promise.resolve([]);
      if (tab === TABS.mascotas) return Promise.resolve([]);
      if (tab === TABS.saldosIniciales) return Promise.resolve([]);
      if (tab === augustTab) return Promise.resolve([headerMovs, augRow1, augRow2]);
      return Promise.resolve([]);
    });

    const sync = createSync(deps);
    await sync.refresh();

    // Both August rows persisted — none skipped despite prior July lastRow=5.
    expect(deps.local.putMovimiento).toHaveBeenCalledTimes(2);
    expect(deps.local.putMovimiento).toHaveBeenCalledWith(
      expect.objectContaining({ id: "aug1" }),
    );
    expect(deps.local.putMovimiento).toHaveBeenCalledWith(
      expect.objectContaining({ id: "aug2" }),
    );
    // Cursor advances to the new month with the correct lastRow.
    expect(deps.local.setSyncCursor).toHaveBeenCalledWith(
      expect.objectContaining({ mes: "2026-08", lastRow: 3 }),
    );
  });
});

// ── rebuildFromSheet ────────────────────────────────────────────────────────

describe("rebuildFromSheet", () => {
  it("flushes outbox, clears all Sheet-derived stores and cursor, then re-reads", async () => {
    const op: Operacion = {
      id: "op-pending",
      tipo: "agregar_movimiento",
      payload: makeMovimiento(),
    };

    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue([op]);
    (deps.sheets.getModifiedTime as ReturnType<typeof vi.fn>).mockResolvedValue(
      "2026-07-20T10:00:00Z",
    );

    const sync = createSync(deps);
    await sync.rebuildFromSheet();

    // Every store derived from the Sheet is wiped before the re-read.
    expect(deps.outbox.markSynced).toHaveBeenCalledWith("op-pending");
    expect(deps.local.clearClientes).toHaveBeenCalledTimes(1);
    expect(deps.local.clearMascotas).toHaveBeenCalledTimes(1);
    expect(deps.local.clearMovimientos).toHaveBeenCalledTimes(1);
    expect(deps.local.clearSaldosIniciales).toHaveBeenCalledTimes(1);
    expect(deps.local.clearSyncCursor).toHaveBeenCalledTimes(1);
    expect(deps.sheets.readTab).toHaveBeenCalledWith(SS_ID, TABS.clientes);

    // Order: pushPending's markSynced → all clears → refresh's read.
    // invocationCallOrder is a monotonically increasing counter shared across mocks.
    const markSyncedOrder =
      (deps.outbox.markSynced as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0]!;
    const clearClientesOrder =
      (deps.local.clearClientes as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0]!;
    const clearCursorOrder =
      (deps.local.clearSyncCursor as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0]!;
    // getModifiedTime is now called twice: first by pushPending's reconcile-before-
    // write (Feature B), then by the authoritative re-read after the clears. The
    // LAST call marks the start of that authoritative re-read — it must come after
    // the clears.
    const getModifiedOrders = (deps.sheets.getModifiedTime as ReturnType<typeof vi.fn>).mock
      .invocationCallOrder;
    const refreshStartOrder = getModifiedOrders[getModifiedOrders.length - 1]!;

    expect(markSyncedOrder).toBeLessThan(clearClientesOrder);
    expect(clearClientesOrder).toBeLessThan(clearCursorOrder);
    expect(clearCursorOrder).toBeLessThan(refreshStartOrder);
  });

  it("is not coalesced with an ambient refresh still in flight", async () => {
    const deps = makeFakeDeps();

    // An ambient refresh (focus/visibility) reads the cursor BEFORE rebuild
    // clears it, matches the remote modifiedTime, and would early-return — but we
    // keep it IN FLIGHT by gating getModifiedTime so it never resolves during the
    // test. If rebuild's authoritative refresh shared the coalescing guard, it
    // would return this stale in-flight promise instead of doing a real read.
    let releaseAmbient!: () => void;
    const ambientGate = new Promise<void>((resolve) => {
      releaseAmbient = resolve;
    });
    (deps.local.getSyncCursor as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);
    (deps.sheets.getModifiedTime as ReturnType<typeof vi.fn>).mockImplementationOnce(async () => {
      await ambientGate; // ambient refresh hangs here, staying in flight
      return "2026-07-20T10:00:00Z";
    });

    const sync = createSync(deps);

    // Start the ambient refresh and let it reach the gated getModifiedTime.
    const ambientDone = sync.refresh();
    await Promise.resolve();

    // rebuild must complete WITHOUT waiting on the hung ambient refresh.
    await sync.rebuildFromSheet();

    // Rebuild's authoritative read really happened (own getModifiedTime + tab read).
    expect(deps.sheets.readTab).toHaveBeenCalledWith(SS_ID, TABS.clientes);
    expect(deps.local.setSyncCursor).toHaveBeenCalled();

    // Clear happened before the authoritative cursor write.
    const clearCursorOrder =
      (deps.local.clearSyncCursor as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0]!;
    const setCursorOrders = (deps.local.setSyncCursor as ReturnType<typeof vi.fn>).mock
      .invocationCallOrder;
    expect(setCursorOrders[setCursorOrders.length - 1]!).toBeGreaterThan(clearCursorOrder);

    releaseAmbient();
    await ambientDone;
  });

  it("does a full refresh even if a cursor still matches (cursor cleared first)", async () => {
    const deps = makeFakeDeps();
    // A stale cursor whose modifiedTime matches remote would normally short-circuit
    // refresh. Clearing it first (getSyncCursor→undefined after clear) must force a
    // full read. Simulate the clear by having getSyncCursor return undefined.
    (deps.local.getSyncCursor as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);

    const sync = createSync(deps);
    await sync.rebuildFromSheet();

    expect(deps.sheets.readTab).toHaveBeenCalledWith(SS_ID, TABS.clientes);
    expect(deps.local.setSyncCursor).toHaveBeenCalled();
  });
});

// ── ensurePeriodo ─────────────────────────────────────────────────────────────

describe("ensurePeriodo – monthly rollover", () => {
  it("ensures the current month movimientos tab exists", async () => {
    const deps = makeFakeDeps();
    (deps.local.getClientes as ReturnType<typeof vi.fn>).mockResolvedValue([
      makeCliente({ id: "c1" }),
    ]);
    (deps.local.getSaldosIniciales as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    (deps.local.getMovimientos as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    const sync = createSync(deps);
    await sync.ensurePeriodo();

    const expectedTab = movimientosTab("2026-07");
    expect(deps.sheets.ensureTab).toHaveBeenCalledWith(SS_ID, expectedTab);
  });

  it("writes Saldos_Iniciales rows for all clients for the current month", async () => {
    const cliente1 = makeCliente({ id: "c1" });
    const cliente2 = makeCliente({ id: "c2", nombre: "Juan" });

    const saldos: SaldoInicial[] = [
      { mes: "2026-06", clienteId: "c1", horasIniciales: 5 },
    ];
    const movimientos: Movimiento[] = [
      makeMovimiento({ clienteId: "c1", horas: -2, fechaHora: "2026-06-10T10:00:00Z" }),
    ];

    const deps = makeFakeDeps();
    (deps.local.getClientes as ReturnType<typeof vi.fn>).mockResolvedValue([cliente1, cliente2]);
    (deps.local.getSaldosIniciales as ReturnType<typeof vi.fn>).mockResolvedValue(saldos);
    (deps.local.getMovimientos as ReturnType<typeof vi.fn>).mockResolvedValue(movimientos);

    const sync = createSync(deps);
    await sync.ensurePeriodo();

    // saldoInicialVigente for c1 at 2026-07 = 5 + (-2) = 3 (from 2026-06 base)
    // saldoInicialVigente for c2 at 2026-07 = 0 (no saldo inicial)
    expect(deps.sheets.appendRows).toHaveBeenCalledWith(
      SS_ID,
      TABS.saldosIniciales,
      expect.arrayContaining([
        saldoInicialAFila({ mes: "2026-07", clienteId: "c1", horasIniciales: 3 }),
        saldoInicialAFila({ mes: "2026-07", clienteId: "c2", horasIniciales: 0 }),
      ]),
    );
  });
});

describe("ensurePeriodo – skips if current month already has saldos", () => {
  it("does not write duplicate saldos when they already exist for this month", async () => {
    const existingSaldos: SaldoInicial[] = [
      { mes: "2026-07", clienteId: "c1", horasIniciales: 3 },
    ];

    const deps = makeFakeDeps();
    (deps.local.getClientes as ReturnType<typeof vi.fn>).mockResolvedValue([makeCliente()]);
    (deps.local.getSaldosIniciales as ReturnType<typeof vi.fn>).mockResolvedValue(existingSaldos);
    (deps.local.getMovimientos as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    const sync = createSync(deps);
    await sync.ensurePeriodo();

    // Should not write saldos if they already exist for current month
    const appendCalls = (deps.sheets.appendRows as ReturnType<typeof vi.fn>).mock.calls;
    const saldoAppends = appendCalls.filter(([, tab]) => tab === TABS.saldosIniciales);
    expect(saldoAppends).toHaveLength(0);
  });
});

// ── ensurePeriodo – yearly rollover ───────────────────────────────────────────

const PREV_SS_ID = "prev-spreadsheet-id";

describe("ensurePeriodo – yearly rollover (prior year exists)", () => {
  it("copies Clientes and Mascotas from the prior year spreadsheet", async () => {
    const headerClientes = ["id", "nombre", "telefono", "notas", "activo", "creado_en"];
    const clienteRow = ["c1", "María", "", "", "TRUE", "2025-01-01T00:00:00Z"];
    const headerMascotas = ["id", "cliente_id", "nombre", "notas", "activa", "creado_en"];
    const mascotaRow = ["m1", "c1", "Toby", "", "TRUE", "2025-01-01T00:00:00Z"];
    const headerSaldos = ["mes", "cliente_id", "horas_iniciales"];

    const deps = makeFakeDeps();
    // Current year (2026) does NOT exist yet; prior year (2025) does.
    (deps.sheets.findWorkspace as ReturnType<typeof vi.fn>).mockImplementation(
      (year: number) => Promise.resolve(year === 2026 ? null : PREV_SS_ID),
    );
    (deps.sheets.readTab as ReturnType<typeof vi.fn>).mockImplementation(
      (sid: string, tab: string) => {
        if (sid === PREV_SS_ID && tab === TABS.clientes)
          return Promise.resolve([headerClientes, clienteRow]);
        if (sid === PREV_SS_ID && tab === TABS.mascotas)
          return Promise.resolve([headerMascotas, mascotaRow]);
        if (sid === PREV_SS_ID && tab === TABS.saldosIniciales)
          return Promise.resolve([headerSaldos]);
        return Promise.resolve([]);
      },
    );
    (deps.local.getClientes as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    (deps.local.getSaldosIniciales as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    (deps.local.getMovimientos as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    const sync = createSync(deps);
    await sync.ensurePeriodo();

    // Clientes copied to the new (current-year) spreadsheet.
    expect(deps.sheets.appendRows).toHaveBeenCalledWith(
      SS_ID,
      TABS.clientes,
      [clienteRow],
    );
    // Mascotas copied to the new spreadsheet.
    expect(deps.sheets.appendRows).toHaveBeenCalledWith(
      SS_ID,
      TABS.mascotas,
      [mascotaRow],
    );
  });

  it("carries closing balances as the first month Saldos_Iniciales", async () => {
    const headerClientes = ["id", "nombre", "telefono", "notas", "activo", "creado_en"];
    const clienteRow = ["c1", "María", "", "", "TRUE", "2025-01-01T00:00:00Z"];
    const headerSaldos = ["mes", "cliente_id", "horas_iniciales"];
    // Prior year opening for c1 in 2025-11 = 8 hours.
    const saldoRow = ["2025-11", "c1", "8"];

    const deps = makeFakeDeps();
    (deps.sheets.findWorkspace as ReturnType<typeof vi.fn>).mockImplementation(
      (year: number) => Promise.resolve(year === 2026 ? null : PREV_SS_ID),
    );
    (deps.sheets.readTab as ReturnType<typeof vi.fn>).mockImplementation(
      (sid: string, tab: string) => {
        if (sid === PREV_SS_ID && tab === TABS.clientes)
          return Promise.resolve([headerClientes, clienteRow]);
        if (sid === PREV_SS_ID && tab === TABS.mascotas) return Promise.resolve([]);
        if (sid === PREV_SS_ID && tab === TABS.saldosIniciales)
          return Promise.resolve([headerSaldos, saldoRow]);
        return Promise.resolve([]);
      },
    );
    (deps.local.getClientes as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    (deps.local.getSaldosIniciales as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    (deps.local.getMovimientos as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    const sync = createSync(deps);
    await sync.ensurePeriodo();

    // Carried balance for c1 written as 2026-01 opening (8, no intervening movs).
    expect(deps.sheets.appendRows).toHaveBeenCalledWith(
      SS_ID,
      TABS.saldosIniciales,
      expect.arrayContaining([
        saldoInicialAFila({ mes: "2026-01", clienteId: "c1", horasIniciales: 8 }),
      ]),
    );
  });

  it("includes the prior December movimientos in the carried closing balance", async () => {
    const headerClientes = ["id", "nombre", "telefono", "notas", "activo", "creado_en"];
    const clienteRow = ["c1", "María", "", "", "TRUE", "2025-01-01T00:00:00Z"];
    const headerSaldos = ["mes", "cliente_id", "horas_iniciales"];
    // December opening for c1 = 10 hours.
    const saldoRow = ["2025-12", "c1", "10"];

    const headerMovs = ["id", "fecha_hora", "tipo", "cliente_id", "mascota_id", "inicio", "fin", "horas", "detalle", "dispositivo"];
    // Two December paseos consuming 3 hours total → closing = 10 - 3 = 7.
    const decRow1 = ["d1", "2025-12-05T10:00:00Z", "paseo", "c1", "", "", "", "-1", "", ""];
    const decRow2 = ["d2", "2025-12-20T10:00:00Z", "paseo", "c1", "", "", "", "-2", "", ""];

    const decTab = movimientosTab("2025-12");

    const deps = makeFakeDeps();
    (deps.sheets.findWorkspace as ReturnType<typeof vi.fn>).mockImplementation(
      (year: number) => Promise.resolve(year === 2026 ? null : PREV_SS_ID),
    );
    (deps.sheets.readTab as ReturnType<typeof vi.fn>).mockImplementation(
      (sid: string, tab: string) => {
        if (sid === PREV_SS_ID && tab === TABS.clientes)
          return Promise.resolve([headerClientes, clienteRow]);
        if (sid === PREV_SS_ID && tab === TABS.mascotas) return Promise.resolve([]);
        if (sid === PREV_SS_ID && tab === TABS.saldosIniciales)
          return Promise.resolve([headerSaldos, saldoRow]);
        if (sid === PREV_SS_ID && tab === decTab)
          return Promise.resolve([headerMovs, decRow1, decRow2]);
        return Promise.resolve([]);
      },
    );
    (deps.local.getClientes as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    (deps.local.getSaldosIniciales as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    (deps.local.getMovimientos as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    const sync = createSync(deps);
    await sync.ensurePeriodo();

    expect(deps.sheets.appendRows).toHaveBeenCalledWith(
      SS_ID,
      TABS.saldosIniciales,
      expect.arrayContaining([
        saldoInicialAFila({ mes: "2026-01", clienteId: "c1", horasIniciales: 7 }),
      ]),
    );
  });

  it("degrades gracefully when the prior December tab read throws", async () => {
    const headerClientes = ["id", "nombre", "telefono", "notas", "activo", "creado_en"];
    const clienteRow = ["c1", "María", "", "", "TRUE", "2025-01-01T00:00:00Z"];
    const headerSaldos = ["mes", "cliente_id", "horas_iniciales"];
    // December opening = 6 hours; no December movimientos (tab read rejects).
    const saldoRow = ["2025-12", "c1", "6"];

    const decTab = movimientosTab("2025-12");

    const deps = makeFakeDeps();
    (deps.sheets.findWorkspace as ReturnType<typeof vi.fn>).mockImplementation(
      (year: number) => Promise.resolve(year === 2026 ? null : PREV_SS_ID),
    );
    (deps.sheets.readTab as ReturnType<typeof vi.fn>).mockImplementation(
      (sid: string, tab: string) => {
        if (sid === PREV_SS_ID && tab === TABS.clientes)
          return Promise.resolve([headerClientes, clienteRow]);
        if (sid === PREV_SS_ID && tab === TABS.mascotas) return Promise.resolve([]);
        if (sid === PREV_SS_ID && tab === TABS.saldosIniciales)
          return Promise.resolve([headerSaldos, saldoRow]);
        if (sid === PREV_SS_ID && tab === decTab)
          return Promise.reject(new Error("HTTP 400: tab not found"));
        return Promise.resolve([]);
      },
    );
    (deps.local.getClientes as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    (deps.local.getSaldosIniciales as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    (deps.local.getMovimientos as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    const sync = createSync(deps);
    // Must NOT reject even though the December tab read throws.
    await expect(sync.ensurePeriodo()).resolves.toEqual({ folderId: FOLDER_ID });

    // Closing = December opening (6), no December movimientos applied.
    expect(deps.sheets.appendRows).toHaveBeenCalledWith(
      SS_ID,
      TABS.saldosIniciales,
      expect.arrayContaining([
        saldoInicialAFila({ mes: "2026-01", clienteId: "c1", horasIniciales: 6 }),
      ]),
    );
  });
});

describe("ensurePeriodo – yearly rollover (no prior year)", () => {
  it("does not copy entities and starts fresh when prior year is missing", async () => {
    const deps = makeFakeDeps();
    // Current year does not exist AND prior year does not exist.
    (deps.sheets.findWorkspace as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    (deps.local.getClientes as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    (deps.local.getSaldosIniciales as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    (deps.local.getMovimientos as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    const sync = createSync(deps);
    await sync.ensurePeriodo();

    // No prior spreadsheet read for copying.
    const readCalls = (deps.sheets.readTab as ReturnType<typeof vi.fn>).mock.calls;
    const priorReads = readCalls.filter(([sid]) => sid !== SS_ID);
    expect(priorReads).toHaveLength(0);
    // Month tab still ensured.
    expect(deps.sheets.ensureTab).toHaveBeenCalledWith(SS_ID, movimientosTab("2026-07"));
  });
});

// ── ensurePeriodo – Movimientos header on tab creation ────────────────────────

describe("ensurePeriodo – writes Movimientos header when tab is newly created", () => {
  it("appends HEADERS.movimientos to the month tab when ensureTab returns true", async () => {
    const deps = makeFakeDeps();
    const tab = movimientosTab("2026-07");
    // Simulate tab being newly created.
    (deps.sheets.ensureTab as ReturnType<typeof vi.fn>).mockResolvedValue(true);

    const sync = createSync(deps);
    await sync.ensurePeriodo();

    const appendCalls = (deps.sheets.appendRows as ReturnType<typeof vi.fn>).mock.calls;
    const headerCall = appendCalls.find(
      ([sid, t, rows]) => sid === SS_ID && t === tab && rows[0]?.join(",") === HEADERS.movimientos.join(","),
    );
    expect(headerCall).toBeDefined();
  });

  it("does NOT append a Movimientos header when ensureTab returns false (tab pre-existed)", async () => {
    const deps = makeFakeDeps();
    const tab = movimientosTab("2026-07");
    // Tab pre-existed — no creation.
    (deps.sheets.ensureTab as ReturnType<typeof vi.fn>).mockResolvedValue(false);

    const sync = createSync(deps);
    await sync.ensurePeriodo();

    const appendCalls = (deps.sheets.appendRows as ReturnType<typeof vi.fn>).mock.calls;
    const headerCall = appendCalls.find(
      ([sid, t, rows]) => sid === SS_ID && t === tab && rows[0]?.join(",") === HEADERS.movimientos.join(","),
    );
    expect(headerCall).toBeUndefined();
  });
});

// ── pushPending – Movimientos header guaranteed on the write path ─────────────

describe("pushPending – ensures Movimientos header before movement writes", () => {
  const movHeader = [...HEADERS.movimientos];

  it("appends the header to an empty existing tab before the movimiento (bug 1)", async () => {
    const mov = makeMovimiento({ fechaHora: "2026-07-15T10:00:00Z" });
    const op: Operacion = { id: "op-h1", tipo: "agregar_movimiento", payload: mov };
    const tab = movimientosTab("2026-07");

    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue([op]);
    // Tab exists (ensureTab false) but is empty (readTab []).
    (deps.sheets.ensureTab as ReturnType<typeof vi.fn>).mockResolvedValue(false);
    (deps.sheets.readTab as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    const appendCalls: string[][][] = [];
    (deps.sheets.appendRows as ReturnType<typeof vi.fn>).mockImplementation(
      (_sid, _tab, rows: string[][]) => {
        appendCalls.push(rows);
        return Promise.resolve();
      },
    );

    const sync = createSync(deps);
    await sync.pushPending();

    // Header appended to the tab, then the movimiento row.
    const tabAppends = (deps.sheets.appendRows as ReturnType<typeof vi.fn>).mock.calls.filter(
      ([, t]) => t === tab,
    );
    expect(tabAppends).toHaveLength(2);
    expect(tabAppends[0]![2]).toEqual([movHeader]);
    expect(tabAppends[1]![2]).toEqual([movimientoAFila(mov)]);
  });

  it("creates the missing tab then appends the header before the movimiento (bug 1)", async () => {
    const mov = makeMovimiento({ fechaHora: "2026-07-15T10:00:00Z" });
    const op: Operacion = { id: "op-h2", tipo: "agregar_movimiento", payload: mov };
    const tab = movimientosTab("2026-07");

    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue([op]);
    // Tab was just created.
    (deps.sheets.ensureTab as ReturnType<typeof vi.fn>).mockResolvedValue(true);
    (deps.sheets.readTab as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    const sync = createSync(deps);
    await sync.pushPending();

    expect(deps.sheets.ensureTab).toHaveBeenCalledWith(SS_ID, tab);
    const tabAppends = (deps.sheets.appendRows as ReturnType<typeof vi.fn>).mock.calls.filter(
      ([, t]) => t === tab,
    );
    expect(tabAppends[0]![2]).toEqual([movHeader]);
    expect(tabAppends[1]![2]).toEqual([movimientoAFila(mov)]);
  });

  it("does NOT append a header when the tab already has one", async () => {
    const mov = makeMovimiento({ fechaHora: "2026-07-15T10:00:00Z" });
    const op: Operacion = { id: "op-h3", tipo: "agregar_movimiento", payload: mov };
    const tab = movimientosTab("2026-07");

    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue([op]);
    (deps.sheets.ensureTab as ReturnType<typeof vi.fn>).mockResolvedValue(false);
    (deps.sheets.readTab as ReturnType<typeof vi.fn>).mockResolvedValue([movHeader]);

    const sync = createSync(deps);
    await sync.pushPending();

    const tabAppends = (deps.sheets.appendRows as ReturnType<typeof vi.fn>).mock.calls.filter(
      ([, t]) => t === tab,
    );
    // Only the movimiento row — no header re-append.
    expect(tabAppends).toHaveLength(1);
    expect(tabAppends[0]![2]).toEqual([movimientoAFila(mov)]);
  });

  it("ensures the header at most once for two movimiento ops in the same pass", async () => {
    const mov1 = makeMovimiento({ id: "mv-a", fechaHora: "2026-07-15T10:00:00Z" });
    const mov2 = makeMovimiento({ id: "mv-b", fechaHora: "2026-07-16T10:00:00Z" });
    const ops: Operacion[] = [
      { id: "op-m1", tipo: "agregar_movimiento", payload: mov1 },
      { id: "op-m2", tipo: "agregar_movimiento", payload: mov2 },
    ];
    const tab = movimientosTab("2026-07");

    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue(ops);
    (deps.sheets.ensureTab as ReturnType<typeof vi.fn>).mockResolvedValue(false);
    (deps.sheets.readTab as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    const sync = createSync(deps);
    await sync.pushPending();

    const headerAppends = (deps.sheets.appendRows as ReturnType<typeof vi.fn>).mock.calls.filter(
      ([, t, rows]) => t === tab && (rows[0] as string[]).join(",") === movHeader.join(","),
    );
    expect(headerAppends).toHaveLength(1);
    // ensureTab consulted at most once for that tab within the pass.
    const ensureTabCalls = (deps.sheets.ensureTab as ReturnType<typeof vi.fn>).mock.calls.filter(
      ([, t]) => t === tab,
    );
    expect(ensureTabCalls).toHaveLength(1);
  });

  it("finishing a walk updates the existing row instead of duplicating (bug 2 ghost)", async () => {
    // Simulate a recreated/empty tab, then push start + finish for the same paseo.
    const paseoStart = makeMovimiento({
      id: "paseo-1",
      tipo: "paseo",
      fechaHora: "2026-07-15T10:00:00Z",
      inicio: "2026-07-15T10:00:00Z",
      horas: 0,
    });
    const paseoFinish = makeMovimiento({
      id: "paseo-1",
      tipo: "paseo",
      fechaHora: "2026-07-15T10:00:00Z",
      inicio: "2026-07-15T10:00:00Z",
      fin: "2026-07-15T10:30:00Z",
      horas: -0.5,
    });
    const ops: Operacion[] = [
      { id: "op-start", tipo: "agregar_movimiento", payload: paseoStart },
      { id: "op-finish", tipo: "actualizar_movimiento", payload: paseoFinish },
    ];
    const tab = movimientosTab("2026-07");

    const deps = makeFakeDeps();
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue(ops);
    (deps.sheets.ensureTab as ReturnType<typeof vi.fn>).mockResolvedValue(false);

    // Model tab state realistically: starts empty, then holds [header, startRow]
    // once the header + start row have been written.
    let tabRows: string[][] = [];
    (deps.sheets.readTab as ReturnType<typeof vi.fn>).mockImplementation((_sid, t) =>
      Promise.resolve(t === tab ? [...tabRows] : []),
    );
    (deps.sheets.appendRows as ReturnType<typeof vi.fn>).mockImplementation(
      (_sid, t, rows: string[][]) => {
        if (t === tab) tabRows = [...tabRows, ...rows];
        return Promise.resolve();
      },
    );

    const sync = createSync(deps);
    await sync.pushPending();

    // Header written exactly once.
    const headerAppends = (deps.sheets.appendRows as ReturnType<typeof vi.fn>).mock.calls.filter(
      ([, t, rows]) => t === tab && (rows[0] as string[]).join(",") === movHeader.join(","),
    );
    expect(headerAppends).toHaveLength(1);

    // The finish op updated the existing row at spreadsheet row 2 (header=row 1).
    expect(deps.sheets.updateRow).toHaveBeenCalledWith(
      SS_ID,
      tab,
      2,
      movimientoAFila(paseoFinish),
    );

    // Movimiento rows appended: only the start row — the finish did NOT append.
    const movAppends = (deps.sheets.appendRows as ReturnType<typeof vi.fn>).mock.calls.filter(
      ([, t, rows]) =>
        t === tab && (rows[0] as string[]).join(",") !== movHeader.join(","),
    );
    expect(movAppends).toHaveLength(1);
    expect(movAppends[0]![2]).toEqual([movimientoAFila(paseoStart)]);
  });
});

// ── pushPending – concurrency guard ───────────────────────────────────────────

describe("pushPending – concurrent calls coalesce", () => {
  it("applies each queued op exactly once when two pushPending calls overlap", async () => {
    const deps = makeFakeDeps();
    const op: Operacion = {
      id: "op-conc",
      tipo: "crear_cliente",
      payload: makeCliente({ id: "c-conc" }),
    };
    (deps.outbox.pending as ReturnType<typeof vi.fn>).mockResolvedValue([op]);

    // Make appendRows slow so the second call starts while the first is running.
    let resolveAppend!: () => void;
    const appendDone = new Promise<void>((r) => { resolveAppend = r; });
    (deps.sheets.appendRows as ReturnType<typeof vi.fn>).mockReturnValueOnce(appendDone);

    const sync = createSync(deps);
    // Fire both calls without awaiting the first.
    const first = sync.pushPending();
    const second = sync.pushPending();

    // Unblock the slow append.
    resolveAppend();
    await Promise.all([first, second]);

    // op must have been applied and marked synced exactly once.
    expect(deps.sheets.appendRows).toHaveBeenCalledTimes(1);
    expect(deps.outbox.markSynced).toHaveBeenCalledTimes(1);
    expect(deps.outbox.markSynced).toHaveBeenCalledWith("op-conc");
  });
});

// ── refresh – concurrency guard ───────────────────────────────────────────────

describe("refresh – concurrent calls coalesce", () => {
  it("reads Clientes tab exactly once when two refresh calls overlap", async () => {
    const deps = makeFakeDeps();

    // Make getModifiedTime slow so the second refresh starts while the first runs.
    let resolveModified!: () => void;
    const modifiedDone = new Promise<void>((r) => { resolveModified = r; });
    (deps.sheets.getModifiedTime as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      modifiedDone.then(() => "2026-07-20T09:00:00Z"),
    );

    const sync = createSync(deps);
    const first = sync.refresh();
    const second = sync.refresh();

    resolveModified();
    await Promise.all([first, second]);

    // readTab for Clientes should be called exactly once despite two concurrent refreshes.
    const readCalls = (deps.sheets.readTab as ReturnType<typeof vi.fn>).mock.calls;
    const clienteReads = readCalls.filter(([, tab]) => tab === TABS.clientes);
    expect(clienteReads).toHaveLength(1);
  });
});
