import { render, screen, act, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { LocalStore } from "@/store/localStore";
import { Outbox } from "@/store/outbox";
import { AppStateProvider, useAppState } from "@/app/AppState";
import type { Sync } from "@/sync/sync";
import type { Cliente, Mascota, Movimiento } from "@/domain/types";

// ── Fake sync ──────────────────────────────────────────────────────────────
function makeFakeSync(): Sync & {
  refreshCalls: number;
  pushPendingCalls: number;
  rebuildCalls: number;
} {
  let refreshCalls = 0;
  let pushPendingCalls = 0;
  let rebuildCalls = 0;
  return {
    get refreshCalls() {
      return refreshCalls;
    },
    get pushPendingCalls() {
      return pushPendingCalls;
    },
    get rebuildCalls() {
      return rebuildCalls;
    },
    async refresh() {
      refreshCalls++;
    },
    async pushPending() {
      pushPendingCalls++;
    },
    async ensurePeriodo() { return { folderId: "" }; },
    async rebuildForLogin() { return { folderId: "" }; },
    async rebuildFromSheet() {
      rebuildCalls++;
    },
  };
}

// ── Shared fixed-time now() factory ──────────────────────────────────────
// These are module-level to satisfy unicorn/consistent-function-scoping.
function nowFixed(): Date {
  return new Date("2025-06-15T10:00:00Z");
}

// ── Unique DB names to avoid cross-test pollution ────────────────────────
let dbCounter = 0;
function freshNames() {
  dbCounter++;
  return { storeDb: `test-store-${dbCounter}`, outboxDb: `test-outbox-${dbCounter}` };
}

async function makeCollab(now: () => Date = () => new Date("2025-06-15T10:00:00Z")) {
  const { storeDb, outboxDb } = freshNames();
  const store = new LocalStore(storeDb);
  await store.open();
  const outbox = new Outbox(outboxDb);
  await outbox.open();
  const sync = makeFakeSync();
  let idCounter = 0;
  const newId = () => `id-${++idCounter}`;
  return { store, outbox, sync, now, newId, dispositivo: "test-device" };
}

// ── Helper: render a consumer component ───────────────────────────────────
function Consumer({
  onRender,
}: {
  onRender: (ctx: ReturnType<typeof useAppState>) => void;
}) {
  const ctx = useAppState();
  onRender(ctx);
  return <div data-testid="consumer">rendered</div>;
}

async function setup(overrides?: Partial<Awaited<ReturnType<typeof makeCollab>>>) {
  const defaults = await makeCollab();
  const deps = { ...defaults, ...overrides };
  let captured: ReturnType<typeof useAppState> | null = null;
  const onRender = (ctx: ReturnType<typeof useAppState>) => {
    captured = ctx;
  };
  const { unmount } = render(
    <AppStateProvider
      store={deps.store}
      outbox={deps.outbox}
      sync={deps.sync}
      now={deps.now}
      newId={deps.newId}
      dispositivo={deps.dispositivo}
    >
      <Consumer onRender={onRender} />
    </AppStateProvider>,
  );
  await waitFor(() => expect(screen.getByTestId("consumer")).toBeTruthy());
  // Wait for the mount effect's load→refresh→reload chain to settle so tests
  // do not race their own dispatches against the initial async reloadState.
  await waitFor(() =>
    expect(
      (deps.sync as ReturnType<typeof makeFakeSync>).refreshCalls,
    ).toBeGreaterThanOrEqual(1),
  );
  await act(async () => {
    await Promise.resolve();
  });
  return { deps, captured: () => captured!, unmount };
}

// ── Tests ──────────────────────────────────────────────────────────────────

describe("AppStateProvider — initial state", () => {
  it("provides empty clientes and mascotas on mount", async () => {
    const { captured } = await setup();
    expect(captured().clientes).toEqual([]);
    expect(captured().mascotas).toEqual([]);
    expect(captured().movimientosMes).toEqual([]);
  });

  it("calls sync.refresh() on mount", async () => {
    const deps = await makeCollab();
    const { deps: used } = await setup(deps);
    await waitFor(() =>
      expect(
        (used.sync as ReturnType<typeof makeFakeSync>).refreshCalls,
      ).toBeGreaterThanOrEqual(1),
    );
  });
});

describe("agregarCliente", () => {
  it("adds cliente to state and persists to store + outbox", async () => {
    const { captured, deps } = await setup();
    await act(async () => {
      await captured().agregarCliente({ nombre: "Ana", activo: true });
    });
    const clientes = captured().clientes;
    expect(clientes).toHaveLength(1);
    expect(clientes[0]?.nombre).toBe("Ana");
    expect(clientes[0]?.activo).toBe(true);

    // stored in IDB
    const stored = await deps.store.getClientes();
    expect(stored).toHaveLength(1);
    expect(stored[0]?.nombre).toBe("Ana");

    // enqueued in outbox
    const ops = await deps.outbox.pending();
    expect(ops.some((o) => o.tipo === "crear_cliente")).toBe(true);
  });
});

describe("editarCliente", () => {
  it("updates existing cliente in state and outbox", async () => {
    const { captured } = await setup();
    let clienteId = "";
    await act(async () => {
      await captured().agregarCliente({ nombre: "Ana", activo: true });
    });
    clienteId = captured().clientes[0]!.id;

    const updated: Cliente = {
      ...captured().clientes[0]!,
      nombre: "Ana Updated",
    };
    await act(async () => {
      await captured().editarCliente(updated);
    });
    expect(captured().clientes[0]?.nombre).toBe("Ana Updated");
    void clienteId;
  });
});

describe("agregarMascota", () => {
  it("adds mascota and persists to store + outbox", async () => {
    const { captured, deps } = await setup();
    await act(async () => {
      await captured().agregarCliente({ nombre: "Ana", activo: true });
    });
    const clienteId = captured().clientes[0]!.id;

    await act(async () => {
      await captured().agregarMascota({ clienteId, nombre: "Rex", activa: true });
    });
    expect(captured().mascotas).toHaveLength(1);
    expect(captured().mascotas[0]?.nombre).toBe("Rex");

    const stored = await deps.store.getMascotas();
    expect(stored).toHaveLength(1);

    const ops = await deps.outbox.pending();
    expect(ops.some((o) => o.tipo === "crear_mascota")).toBe(true);
  });
});

describe("editarMascota", () => {
  it("updates mascota in state and outbox", async () => {
    const { captured } = await setup();
    await act(async () => {
      await captured().agregarCliente({ nombre: "Ana", activo: true });
    });
    const clienteId = captured().clientes[0]!.id;
    await act(async () => {
      await captured().agregarMascota({ clienteId, nombre: "Rex", activa: true });
    });

    const updated: Mascota = { ...captured().mascotas[0]!, nombre: "Rex 2" };
    await act(async () => {
      await captured().editarMascota(updated);
    });
    expect(captured().mascotas[0]?.nombre).toBe("Rex 2");
  });
});

describe("agregarHoras", () => {
  it("creates movimiento tipo horas_agregadas and enqueues to outbox", async () => {
    const now = nowFixed;
    const { captured, deps } = await setup({ ...(await makeCollab(now)) });
    await act(async () => {
      await captured().agregarCliente({ nombre: "Ana", activo: true });
    });
    const clienteId = captured().clientes[0]!.id;

    await act(async () => {
      await captured().agregarHoras(clienteId, 2, "prepago");
    });
    const movs = captured().movimientosMes;
    expect(movs).toHaveLength(1);
    const m = movs[0]!;
    expect(m.tipo).toBe("horas_agregadas");
    expect(m.horas).toBe(2);
    expect(m.detalle).toBe("prepago");
    expect(m.clienteId).toBe(clienteId);

    const ops = await deps.outbox.pending();
    expect(ops.some((o) => o.tipo === "agregar_movimiento")).toBe(true);
  });
});

describe("iniciarPaseo", () => {
  it("creates active paseo movimiento in state", async () => {
    const now = nowFixed;
    const { captured } = await setup({ ...(await makeCollab(now)) });
    await act(async () => {
      await captured().agregarCliente({ nombre: "Ana", activo: true });
    });
    const clienteId = captured().clientes[0]!.id;
    await act(async () => {
      await captured().agregarMascota({ clienteId, nombre: "Rex", activa: true });
    });
    const mascotaId = captured().mascotas[0]!.id;

    await act(async () => {
      await captured().iniciarPaseo(mascotaId);
    });
    const movs = captured().movimientosMes;
    expect(movs).toHaveLength(1);
    const m = movs[0]!;
    expect(m.tipo).toBe("paseo");
    expect(m.inicio).toBeDefined();
    expect(m.fin).toBeUndefined();
  });

  it("rejects second active walk for same mascota", async () => {
    const now = nowFixed;
    const { captured } = await setup({ ...(await makeCollab(now)) });
    await act(async () => {
      await captured().agregarCliente({ nombre: "Ana", activo: true });
    });
    const clienteId = captured().clientes[0]!.id;
    await act(async () => {
      await captured().agregarMascota({ clienteId, nombre: "Rex", activa: true });
    });
    const mascotaId = captured().mascotas[0]!.id;

    await act(async () => {
      await captured().iniciarPaseo(mascotaId);
    });
    // Second attempt must throw
    await expect(
      act(async () => {
        await captured().iniciarPaseo(mascotaId);
      }),
    ).rejects.toThrow();
  });

  it("mirrors active walk to localStore", async () => {
    const now = nowFixed;
    const { captured, deps } = await setup({ ...(await makeCollab(now)) });
    await act(async () => {
      await captured().agregarCliente({ nombre: "Ana", activo: true });
    });
    const clienteId = captured().clientes[0]!.id;
    await act(async () => {
      await captured().agregarMascota({ clienteId, nombre: "Rex", activa: true });
    });
    const mascotaId = captured().mascotas[0]!.id;
    await act(async () => {
      await captured().iniciarPaseo(mascotaId);
    });
    const activeWalks = deps.store.getActiveWalks();
    expect(activeWalks).toHaveLength(1);
    expect(activeWalks[0]?.mascotaId).toBe(mascotaId);
  });
});

describe("terminarPaseo", () => {
  it("sets fin and computes horas consumed, clears active walk mirror", async () => {
    // Use fixed times: walk starts at T0, ends at T0+30min.
    // now() returns the fixed start until iniciarPaseo is called, then fixed fin.
    const inicioDate = new Date("2025-06-15T10:00:00Z");
    const finDate = new Date("2025-06-15T10:30:00Z");
    let useFinNext = false;
    const now = () => (useFinNext ? finDate : inicioDate);
    const { captured, deps } = await setup({ ...(await makeCollab(now)) });
    await act(async () => {
      await captured().agregarCliente({ nombre: "Ana", activo: true });
    });
    const clienteId = captured().clientes[0]!.id;
    await act(async () => {
      await captured().agregarMascota({ clienteId, nombre: "Rex", activa: true });
    });
    const mascotaId = captured().mascotas[0]!.id;

    await act(async () => {
      await captured().iniciarPaseo(mascotaId);
    });
    const movId = captured().movimientosMes[0]!.id;

    // Switch to fin time before terminating
    useFinNext = true;
    await act(async () => {
      await captured().terminarPaseo(movId, 0.5);
    });
    const m = captured().movimientosMes.find((x: Movimiento) => x.id === movId)!;
    expect(m.fin).toBeDefined();
    // Caller passes the consumed hours (0.5), so horas = -0.5
    expect(m.horas).toBeCloseTo(-0.5);

    // active walk mirror cleared
    expect(deps.store.getActiveWalks()).toHaveLength(0);

    // outbox has actualizar_movimiento
    const ops = await deps.outbox.pending();
    expect(ops.some((o) => o.tipo === "actualizar_movimiento")).toBe(true);
  });

  it("respects consumidoEditable override", async () => {
    const inicioDate = new Date("2025-06-15T10:00:00Z");
    const finDate = new Date("2025-06-15T11:30:00Z");
    let useFinNext = false;
    const now = () => (useFinNext ? finDate : inicioDate);
    const { captured } = await setup({ ...(await makeCollab(now)) });
    await act(async () => {
      await captured().agregarCliente({ nombre: "Ana", activo: true });
    });
    const clienteId = captured().clientes[0]!.id;
    await act(async () => {
      await captured().agregarMascota({ clienteId, nombre: "Rex", activa: true });
    });
    const mascotaId = captured().mascotas[0]!.id;
    await act(async () => {
      await captured().iniciarPaseo(mascotaId);
    });
    const movId = captured().movimientosMes[0]!.id;
    useFinNext = true;
    await act(async () => {
      await captured().terminarPaseo(movId, 0.25);
    });
    const m = captured().movimientosMes.find((x: Movimiento) => x.id === movId)!;
    expect(m.horas).toBeCloseTo(-0.25);
  });
});

describe("editarMovimiento", () => {
  it("updates horas and detalle, persists to store + outbox", async () => {
    const now = nowFixed;
    const { captured, deps } = await setup({ ...(await makeCollab(now)) });
    await act(async () => {
      await captured().agregarCliente({ nombre: "Ana", activo: true });
    });
    const clienteId = captured().clientes[0]!.id;
    await act(async () => {
      await captured().agregarHoras(clienteId, 2, "prepago");
    });
    const movId = captured().movimientosMes[0]!.id;

    await act(async () => {
      await captured().editarMovimiento(movId, { horas: 5, detalle: "corregido" });
    });

    const m = captured().movimientosMes.find((x: Movimiento) => x.id === movId)!;
    expect(m.horas).toBe(5);
    expect(m.detalle).toBe("corregido");

    const stored = (await deps.store.getMovimientos()).find((x) => x.id === movId)!;
    expect(stored.horas).toBe(5);
    expect(stored.detalle).toBe("corregido");

    const ops = await deps.outbox.pending();
    expect(ops.some((o) => o.tipo === "actualizar_movimiento")).toBe(true);
  });

  it("throws when the movimiento does not exist", async () => {
    const { captured } = await setup({ ...(await makeCollab(nowFixed)) });
    await expect(
      act(async () => {
        await captured().editarMovimiento("nope", { horas: 1 });
      }),
    ).rejects.toThrow();
  });
});

describe("anularMovimiento", () => {
  it("marks the movimiento anulado and excludes it from saldo", async () => {
    const now = nowFixed;
    const { captured, deps } = await setup({ ...(await makeCollab(now)) });
    await act(async () => {
      await captured().agregarCliente({ nombre: "Ana", activo: true });
    });
    const clienteId = captured().clientes[0]!.id;
    await act(async () => {
      await captured().agregarHoras(clienteId, 4);
    });
    const movId = captured().movimientosMes[0]!.id;
    expect(captured().saldoDe(clienteId)).toBe(4);

    await act(async () => {
      await captured().anularMovimiento(movId);
    });

    const m = captured().movimientosMes.find((x: Movimiento) => x.id === movId)!;
    expect(m.anulado).toBe(true);
    expect(captured().saldoDe(clienteId)).toBe(0);

    const stored = (await deps.store.getMovimientos()).find((x) => x.id === movId)!;
    expect(stored.anulado).toBe(true);

    const ops = await deps.outbox.pending();
    expect(ops.some((o) => o.tipo === "actualizar_movimiento")).toBe(true);
  });
});

describe("saldoDe / estadoDe", () => {
  it("returns correct saldo after adding horas", async () => {
    const now = nowFixed;
    const { captured } = await setup({ ...(await makeCollab(now)) });
    await act(async () => {
      await captured().agregarCliente({ nombre: "Ana", activo: true });
    });
    const clienteId = captured().clientes[0]!.id;
    await act(async () => {
      await captured().agregarHoras(clienteId, 3);
    });
    expect(captured().saldoDe(clienteId)).toBe(3);
    expect(captured().estadoDe(clienteId)).toBe("al_dia");
  });

  it("returns mora when saldo is negative", async () => {
    const now = nowFixed;
    const { captured } = await setup({ ...(await makeCollab(now)) });
    await act(async () => {
      await captured().agregarCliente({ nombre: "Ana", activo: true });
    });
    const clienteId = captured().clientes[0]!.id;
    await act(async () => {
      await captured().agregarHoras(clienteId, -2);
    });
    expect(captured().saldoDe(clienteId)).toBe(-2);
    expect(captured().estadoDe(clienteId)).toBe("mora");
  });

  it("adds current-month Saldos_Iniciales opening balance", async () => {
    const now = nowFixed; // 2025-06-15 → mes 2025-06
    const deps = await makeCollab(now);
    // Seed a cliente and an opening balance of 5 for the current month.
    const cliente: Cliente = {
      id: "c-open",
      nombre: "Con Apertura",
      activo: true,
      creadoEn: "2025-06-01T00:00:00.000Z",
    };
    await deps.store.putCliente(cliente);
    await deps.store.putSaldoInicial({
      mes: "2025-06",
      clienteId: "c-open",
      horasIniciales: 5,
    });
    // A paseo consuming 2 hours this month.
    const paseo: Movimiento = {
      id: "mov-open",
      fechaHora: "2025-06-10T09:00:00.000Z",
      tipo: "paseo",
      clienteId: "c-open",
      mascotaId: "m1",
      inicio: "2025-06-10T09:00:00.000Z",
      fin: "2025-06-10T11:00:00.000Z",
      horas: -2,
    };
    await deps.store.putMovimiento(paseo);

    const { captured } = await setup(deps);
    await waitFor(() => {
      expect(captured().clientes.some((c) => c.id === "c-open")).toBe(true);
    });
    // Opening 5 + movimiento -2 = 3 (NOT -2)
    expect(captured().saldoDe("c-open")).toBe(3);
    expect(captured().estadoDe("c-open")).toBe("al_dia");
  });

  it("falls back to saldoInicialVigente when current month has no opening row", async () => {
    const now = nowFixed; // 2025-06
    const deps = await makeCollab(now);
    const cliente: Cliente = {
      id: "c-skip",
      nombre: "Mes Saltado",
      activo: true,
      creadoEn: "2025-04-01T00:00:00.000Z",
    };
    await deps.store.putCliente(cliente);
    // Opening row exists for an EARLIER month (2025-04) but NOT for 2025-06.
    await deps.store.putSaldoInicial({
      mes: "2025-04",
      clienteId: "c-skip",
      horasIniciales: 10,
    });
    // A movimiento in the intermediate month (2025-05): -3
    const movMayo: Movimiento = {
      id: "mov-mayo",
      fechaHora: "2025-05-20T09:00:00.000Z",
      tipo: "horas_agregadas",
      clienteId: "c-skip",
      horas: -3,
    };
    await deps.store.putMovimiento(movMayo);
    // A movimiento in the current month (2025-06): -1
    const movJunio: Movimiento = {
      id: "mov-junio",
      fechaHora: "2025-06-05T09:00:00.000Z",
      tipo: "horas_agregadas",
      clienteId: "c-skip",
      horas: -1,
    };
    await deps.store.putMovimiento(movJunio);

    const { captured } = await setup(deps);
    await waitFor(() => {
      expect(captured().clientes.some((c) => c.id === "c-skip")).toBe(true);
    });
    // saldoInicialVigente: base 10 (April) + May movimiento -3 = 7 opening for June.
    // Then + June movimiento -1 = 6.
    expect(captured().saldoDe("c-skip")).toBe(6);
  });
});

describe("reconstruirCache", () => {
  it("calls sync.rebuildFromSheet then reloads state from the store", async () => {
    const { captured, deps } = await setup();
    const fakeSync = deps.sync as ReturnType<typeof makeFakeSync>;
    const before = fakeSync.rebuildCalls;

    // Simulate the Sheet becoming authoritative: a cliente lands in the store
    // that the reducer hasn't loaded yet. reloadState (run after rebuild) picks
    // it up.
    await deps.store.putCliente({
      id: "c-fromsheet",
      nombre: "Desde Sheet",
      activo: true,
      creadoEn: "2026-07-01T10:00:00Z",
    });

    await act(async () => {
      await captured().reconstruirCache();
    });

    expect(fakeSync.rebuildCalls).toBe(before + 1);
    expect(captured().clientes.some((c) => c.id === "c-fromsheet")).toBe(true);
  });
});

describe("sync.refresh on visibility/focus", () => {
  it("calls refresh when document becomes visible", async () => {
    const deps = await makeCollab();
    const fakeSync = deps.sync as ReturnType<typeof makeFakeSync>;
    await setup(deps);
    const before = fakeSync.refreshCalls;

    await act(async () => {
      Object.defineProperty(document, "visibilityState", {
        value: "visible",
        writable: true,
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(fakeSync.refreshCalls).toBeGreaterThan(before);
  });

  it("does NOT call setInterval with long intervals (no app polling)", async () => {
    // Spy on setInterval BEFORE mounting.
    // vitest itself calls setInterval(checkRealTimersCallback, 50) internally —
    // we filter those out and only assert no app-level intervals (> 1000ms) were set.
    const appIntervals: number[] = [];
    const origSetInterval = globalThis.setInterval.bind(globalThis);
    const setIntervalSpy = vi
      .spyOn(globalThis, "setInterval")
      .mockImplementation((fn: TimerHandler, delay?: number, ...args: unknown[]) => {
        if (typeof delay === "number" && delay > 1000) {
          appIntervals.push(delay);
        }
        return origSetInterval(fn, delay, ...args);
      });
    try {
      await setup();
      // No app-level polling intervals should have been set.
      expect(appIntervals).toHaveLength(0);
    } finally {
      setIntervalSpy.mockRestore();
    }
  });
});

describe("AppStateProvider — loading state", () => {
  beforeEach(() => {
    // Reset visibility state
    Object.defineProperty(document, "visibilityState", {
      value: "visible",
      writable: true,
      configurable: true,
    });
  });

  it("loads clientes from store on mount", async () => {
    const deps = await makeCollab();
    // Pre-seed a cliente
    const cliente: Cliente = {
      id: "pre1",
      nombre: "PreSeeded",
      activo: true,
      creadoEn: new Date("2025-06-15T09:00:00Z").toISOString(),
    };
    await deps.store.putCliente(cliente);

    const { captured } = await setup(deps);
    await waitFor(() => {
      expect(captured().clientes.some((c) => c.id === "pre1")).toBe(true);
    });
  });

  it("loads movimientosMes for the current month only", async () => {
    const now = nowFixed;
    const deps = await makeCollab(now);
    // Seed a movimiento in June 2025
    const mov: Movimiento = {
      id: "mov1",
      fechaHora: "2025-06-10T08:00:00.000Z",
      tipo: "horas_agregadas",
      clienteId: "c1",
      horas: 2,
    };
    await deps.store.putMovimiento(mov);
    // Seed a movimiento in May 2025 (different month)
    const movMay: Movimiento = {
      id: "mov2",
      fechaHora: "2025-05-10T08:00:00.000Z",
      tipo: "horas_agregadas",
      clienteId: "c1",
      horas: 1,
    };
    await deps.store.putMovimiento(movMay);

    const { captured } = await setup(deps);
    await waitFor(() => {
      const june = captured().movimientosMes.find((m) => m.id === "mov1");
      const may = captured().movimientosMes.find((m) => m.id === "mov2");
      expect(june).toBeDefined();
      expect(may).toBeUndefined();
    });
  });
});
