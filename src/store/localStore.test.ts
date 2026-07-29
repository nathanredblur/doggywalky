import { describe, it, expect, beforeEach } from "vitest";
import { LocalStore } from "@/store/localStore";
import type { Cliente, Mascota } from "@/domain/types";
import { mov } from "@/domain/test-utils";

// fake-indexeddb/auto is loaded in setup.ts. It provides a fresh global IDB
// environment per test *file*, but within a file the same DB name reuses the
// same store. We generate a unique DB name inside each beforeEach so that
// every test gets an empty database.

function makeCliente(overrides?: Partial<Cliente>): Cliente {
  return {
    id: crypto.randomUUID(),
    nombre: "Ana",
    activo: true,
    creadoEn: "2026-07-01T10:00:00Z",
    ...overrides,
  };
}

function makeMascota(clienteId: string, overrides?: Partial<Mascota>): Mascota {
  return {
    id: crypto.randomUUID(),
    clienteId,
    nombre: "Toby",
    activa: true,
    creadoEn: "2026-07-01T10:00:00Z",
    ...overrides,
  };
}

describe("LocalStore – clientes", () => {
  let store: LocalStore;

  beforeEach(async () => {
    store = new LocalStore(`test-${crypto.randomUUID()}`);
    await store.open();
  });

  it("putCliente / getCliente round trip", async () => {
    const c = makeCliente();
    await store.putCliente(c);
    const found = await store.getCliente(c.id);
    expect(found).toEqual(c);
  });

  it("getClientes returns all stored clientes", async () => {
    const c1 = makeCliente({ nombre: "Ana" });
    const c2 = makeCliente({ nombre: "Luis" });
    await store.putCliente(c1);
    await store.putCliente(c2);
    const all = await store.getClientes();
    expect(all).toHaveLength(2);
    const ids = all.map((c) => c.id);
    expect(ids).toContain(c1.id);
    expect(ids).toContain(c2.id);
  });

  it("getCliente returns undefined for unknown id", async () => {
    const found = await store.getCliente("nonexistent");
    expect(found).toBeUndefined();
  });

  it("putCliente overwrites existing record", async () => {
    const c = makeCliente({ nombre: "Ana" });
    await store.putCliente(c);
    const updated: Cliente = { ...c, nombre: "Ana Updated" };
    await store.putCliente(updated);
    const found = await store.getCliente(c.id);
    expect(found?.nombre).toBe("Ana Updated");
    const all = await store.getClientes();
    expect(all).toHaveLength(1);
  });
});

describe("LocalStore – mascotas", () => {
  let store: LocalStore;

  beforeEach(async () => {
    store = new LocalStore(`test-${crypto.randomUUID()}`);
    await store.open();
  });

  it("putMascota / getMascota round trip", async () => {
    const c = makeCliente();
    const m = makeMascota(c.id);
    await store.putMascota(m);
    const found = await store.getMascota(m.id);
    expect(found).toEqual(m);
  });

  it("getMascotas returns all stored mascotas", async () => {
    const cId = crypto.randomUUID();
    const m1 = makeMascota(cId, { nombre: "Toby" });
    const m2 = makeMascota(cId, { nombre: "Lola" });
    await store.putMascota(m1);
    await store.putMascota(m2);
    const all = await store.getMascotas();
    expect(all).toHaveLength(2);
  });
});

describe("LocalStore – movimientos", () => {
  let store: LocalStore;

  beforeEach(async () => {
    store = new LocalStore(`test-${crypto.randomUUID()}`);
    await store.open();
  });

  it("putMovimiento / getMovimientos round trip returns domain types (no mes field)", async () => {
    const m = mov({ tipo: "paseo", horas: 1, fechaHora: "2026-07-15T09:00:00Z" });
    await store.putMovimiento(m);
    const all = await store.getMovimientos();
    expect(all).toHaveLength(1);
    const retrieved = all[0];
    expect(retrieved).toBeDefined();
    if (retrieved) {
      expect(retrieved).toEqual(m);
      // mes must NOT be present on returned domain type
      expect(Object.keys(retrieved)).not.toContain("mes");
    }
  });

  it("getMovimientosPorMes uses by_mes index and filters correctly", async () => {
    const julio = mov({ tipo: "paseo", horas: 1, fechaHora: "2026-07-15T09:00:00Z" });
    const agosto = mov({ tipo: "paseo", horas: 2, fechaHora: "2026-08-05T10:00:00Z" });
    const julio2 = mov({ tipo: "ajuste", horas: -1, fechaHora: "2026-07-20T08:00:00Z" });
    await store.putMovimiento(julio);
    await store.putMovimiento(agosto);
    await store.putMovimiento(julio2);

    const julioResults = await store.getMovimientosPorMes("2026-07");
    expect(julioResults).toHaveLength(2);
    const julioIds = julioResults.map((m) => m.id);
    expect(julioIds).toContain(julio.id);
    expect(julioIds).toContain(julio2.id);

    const agostoResults = await store.getMovimientosPorMes("2026-08");
    expect(agostoResults).toHaveLength(1);
    expect(agostoResults[0]?.id).toBe(agosto.id);
  });

  it("getMovimientosPorMes returns clean domain objects (no mes field)", async () => {
    const m = mov({ tipo: "paseo", horas: 1, fechaHora: "2026-07-15T09:00:00Z" });
    await store.putMovimiento(m);
    const results = await store.getMovimientosPorMes("2026-07");
    expect(results[0]).toBeDefined();
    if (results[0]) {
      expect(Object.keys(results[0])).not.toContain("mes");
    }
  });
});

describe("LocalStore – active walks (localStorage)", () => {
  let store: LocalStore;

  beforeEach(async () => {
    store = new LocalStore(`test-${crypto.randomUUID()}`);
    await store.open();
    localStorage.clear();
  });

  it("getActiveWalks returns empty array initially", () => {
    const walks = store.getActiveWalks();
    expect(walks).toEqual([]);
  });

  it("setActiveWalk persists a walk", () => {
    const walk = {
      id: crypto.randomUUID(),
      clienteId: "c1",
      mascotaId: "m1",
      inicio: "2026-07-15T09:00:00Z",
    };
    store.setActiveWalk(walk);
    const walks = store.getActiveWalks();
    expect(walks).toHaveLength(1);
    expect(walks[0]).toEqual(walk);
  });

  it("setActiveWalk overwrites walk with same id", () => {
    const id = crypto.randomUUID();
    const walk1 = { id, clienteId: "c1", mascotaId: "m1", inicio: "2026-07-15T09:00:00Z" };
    const walk2 = { id, clienteId: "c1", mascotaId: "m1", inicio: "2026-07-15T10:00:00Z" };
    store.setActiveWalk(walk1);
    store.setActiveWalk(walk2);
    const walks = store.getActiveWalks();
    expect(walks).toHaveLength(1);
    expect(walks[0]?.inicio).toBe("2026-07-15T10:00:00Z");
  });

  it("clearActiveWalk removes the walk", () => {
    const id = crypto.randomUUID();
    store.setActiveWalk({ id, clienteId: "c1", mascotaId: "m1", inicio: "2026-07-15T09:00:00Z" });
    store.clearActiveWalk(id);
    const walks = store.getActiveWalks();
    expect(walks).toHaveLength(0);
  });

  it("clearActiveWalks() elimina todos los paseos activos", () => {
    store.setActiveWalk({ id: "w1", clienteId: "c1", mascotaId: "m1", inicio: "2026-01-01T00:00:00.000Z" });
    store.setActiveWalk({ id: "w2", clienteId: "c1", mascotaId: "m2", inicio: "2026-01-01T00:00:00.000Z" });
    expect(store.getActiveWalks()).toHaveLength(2);
    store.clearActiveWalks();
    expect(store.getActiveWalks()).toHaveLength(0);
  });

  it("multiple walks coexist, clearActiveWalk removes only the target", () => {
    const id1 = crypto.randomUUID();
    const id2 = crypto.randomUUID();
    store.setActiveWalk({ id: id1, clienteId: "c1", mascotaId: "m1", inicio: "2026-07-15T09:00:00Z" });
    store.setActiveWalk({ id: id2, clienteId: "c2", mascotaId: "m2", inicio: "2026-07-15T10:00:00Z" });
    store.clearActiveWalk(id1);
    const walks = store.getActiveWalks();
    expect(walks).toHaveLength(1);
    expect(walks[0]?.id).toBe(id2);
  });
});

describe("LocalStore – sync cursor", () => {
  let store: LocalStore;

  beforeEach(async () => {
    store = new LocalStore(`test-${crypto.randomUUID()}`);
    await store.open();
  });

  it("getSyncCursor returns undefined initially", async () => {
    const cursor = await store.getSyncCursor();
    expect(cursor).toBeUndefined();
  });

  it("setSyncCursor / getSyncCursor round trip with mes field", async () => {
    const cursor = { modifiedTime: "2026-07-01T00:00:00Z", mes: "2026-07", lastRow: 5 };
    await store.setSyncCursor(cursor);
    const result = await store.getSyncCursor();
    expect(result).toEqual(cursor);
  });

  it("setSyncCursor overwrites previous value, preserving mes", async () => {
    await store.setSyncCursor({ modifiedTime: "2026-07-01T00:00:00Z", mes: "2026-07", lastRow: 3 });
    await store.setSyncCursor({ modifiedTime: "2026-08-01T00:00:00Z", mes: "2026-08", lastRow: 1 });
    const result = await store.getSyncCursor();
    expect(result).toEqual({ modifiedTime: "2026-08-01T00:00:00Z", mes: "2026-08", lastRow: 1 });
  });

  it("clearSyncCursor removes the cursor so getSyncCursor returns undefined", async () => {
    await store.setSyncCursor({ modifiedTime: "2026-07-01T00:00:00Z", mes: "2026-07", lastRow: 3 });
    await store.clearSyncCursor();
    const result = await store.getSyncCursor();
    expect(result).toBeUndefined();
  });

  it("clearSyncCursor is a no-op when no cursor exists", async () => {
    await store.clearSyncCursor();
    expect(await store.getSyncCursor()).toBeUndefined();
  });
});

describe("LocalStore – clearMovimientos", () => {
  let store: LocalStore;

  beforeEach(async () => {
    store = new LocalStore(`test-${crypto.randomUUID()}`);
    await store.open();
  });

  it("clears all stored movimientos", async () => {
    await store.putMovimiento(mov({ tipo: "paseo", horas: 1, fechaHora: "2026-07-15T09:00:00Z" }));
    await store.putMovimiento(mov({ tipo: "ajuste", horas: -1, fechaHora: "2026-08-05T10:00:00Z" }));
    expect(await store.getMovimientos()).toHaveLength(2);

    await store.clearMovimientos();

    expect(await store.getMovimientos()).toHaveLength(0);
  });

  it("leaves clientes and mascotas untouched", async () => {
    const c = makeCliente();
    await store.putCliente(c);
    await store.putMascota(makeMascota(c.id));
    await store.putMovimiento(mov({ tipo: "paseo", horas: 1, fechaHora: "2026-07-15T09:00:00Z" }));

    await store.clearMovimientos();

    expect(await store.getClientes()).toHaveLength(1);
    expect(await store.getMascotas()).toHaveLength(1);
    expect(await store.getMovimientos()).toHaveLength(0);
  });
});

describe("LocalStore – clearClientes / clearMascotas / clearSaldosIniciales", () => {
  let store: LocalStore;

  beforeEach(async () => {
    store = new LocalStore(`test-${crypto.randomUUID()}`);
    await store.open();
  });

  it("clears each Sheet-derived store independently", async () => {
    const c = makeCliente();
    await store.putCliente(c);
    await store.putMascota(makeMascota(c.id));
    await store.putSaldoInicial({ mes: "2026-07", clienteId: c.id, horasIniciales: 5 });

    await store.clearClientes();
    expect(await store.getClientes()).toHaveLength(0);
    expect(await store.getMascotas()).toHaveLength(1);
    expect(await store.getSaldosIniciales()).toHaveLength(1);

    await store.clearMascotas();
    expect(await store.getMascotas()).toHaveLength(0);
    expect(await store.getSaldosIniciales()).toHaveLength(1);

    await store.clearSaldosIniciales();
    expect(await store.getSaldosIniciales()).toHaveLength(0);
  });
});

describe("LocalStore – clientesConLink", () => {
  let store: LocalStore;

  beforeEach(async () => {
    store = new LocalStore(`test-${crypto.randomUUID()}`);
    await store.open();
  });

  it("getClientesConLink returns empty array initially", async () => {
    const ids = await store.getClientesConLink();
    expect(ids).toEqual([]);
  });

  it("addClienteConLink / getClientesConLink round trip", async () => {
    await store.addClienteConLink("c1");
    const ids = await store.getClientesConLink();
    expect(ids).toContain("c1");
    expect(ids).toHaveLength(1);
  });

  it("addClienteConLink is idempotent (set semantics)", async () => {
    await store.addClienteConLink("c1");
    await store.addClienteConLink("c1");
    const ids = await store.getClientesConLink();
    expect(ids).toHaveLength(1);
  });

  it("addClienteConLink accumulates multiple ids", async () => {
    await store.addClienteConLink("c1");
    await store.addClienteConLink("c2");
    await store.addClienteConLink("c3");
    const ids = await store.getClientesConLink();
    expect(ids).toHaveLength(3);
    expect(ids).toContain("c2");
  });
});

describe("LocalStore – persistence across reopen", () => {
  // Both store instances share the same DB name to simulate reopen.
  // The name is fixed per describe-block (not regenerated per test) so both
  // instances can share state within a test.

  it("data written in one instance is readable in a new instance", async () => {
    const DB = `test-reopen-${crypto.randomUUID()}`;
    const c = makeCliente({ nombre: "Persisted" });
    const mascota = makeMascota(c.id);
    const movimiento = mov({ tipo: "paseo", horas: 1, fechaHora: "2026-07-15T09:00:00Z" });

    const store1 = new LocalStore(DB);
    await store1.open();
    await store1.putCliente(c);
    await store1.putMascota(mascota);
    await store1.putMovimiento(movimiento);

    // Second instance — same DB name, should see the data
    const store2 = new LocalStore(DB);
    await store2.open();

    const foundCliente = await store2.getCliente(c.id);
    expect(foundCliente).toEqual(c);

    const foundMascota = await store2.getMascota(mascota.id);
    expect(foundMascota).toEqual(mascota);

    const foundMovimientos = await store2.getMovimientos();
    expect(foundMovimientos).toHaveLength(1);
    expect(foundMovimientos[0]?.id).toBe(movimiento.id);
  });

  it("movimientosPorMes index persists across reopen", async () => {
    const DB = `test-reopen-${crypto.randomUUID()}`;
    const movJulio = mov({ tipo: "paseo", horas: 1, fechaHora: "2026-07-10T09:00:00Z" });
    const movAgosto = mov({ tipo: "paseo", horas: 2, fechaHora: "2026-08-10T09:00:00Z" });

    const store1 = new LocalStore(DB);
    await store1.open();
    await store1.putMovimiento(movJulio);
    await store1.putMovimiento(movAgosto);

    const store2 = new LocalStore(DB);
    await store2.open();
    const results = await store2.getMovimientosPorMes("2026-07");
    expect(results).toHaveLength(1);
    expect(results[0]?.id).toBe(movJulio.id);
  });
});
