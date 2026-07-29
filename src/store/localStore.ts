import { openDB, type IDBPDatabase } from "idb";
import type { Cliente, Mascota, Movimiento, SaldoInicial } from "@/domain/types";
import { mesDe } from "@/domain/cierre";

// Internal stored shape for Movimiento — adds derived mes field for indexing.
// Not exported; the public API always returns clean Movimiento domain types.
interface StoredMovimiento extends Movimiento {
  mes: string;
}

// Composite key for SaldoInicial: `${mes}|${clienteId}`
type SaldoInicialKey = string;

function saldoKey(mes: string, clienteId: string): SaldoInicialKey {
  return `${mes}|${clienteId}`;
}

interface DogwalksDB {
  clientes: {
    key: string;
    value: Cliente;
  };
  mascotas: {
    key: string;
    value: Mascota;
  };
  movimientos: {
    key: string;
    value: StoredMovimiento;
    indexes: { by_mes: string };
  };
  saldosIniciales: {
    key: SaldoInicialKey;
    value: SaldoInicial & { pk: SaldoInicialKey };
  };
  meta: {
    key: string;
    value: { key: string; value: string };
  };
}

const LS_ACTIVE_WALKS_KEY = "dogwalks:active_walks";

export interface ActiveWalk {
  id: string;
  clienteId: string;
  mascotaId: string;
  inicio: string;
}

function stripMes({ mes: _omitted, ...domain }: StoredMovimiento): Movimiento {
  void _omitted;
  return domain;
}

export class LocalStore {
  private db: IDBPDatabase<DogwalksDB> | null = null;
  private readonly dbName: string;

  constructor(dbName = "dogwalks") {
    this.dbName = dbName;
  }

  async open(): Promise<void> {
    this.db = await openDB<DogwalksDB>(this.dbName, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("clientes")) {
          db.createObjectStore("clientes", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("mascotas")) {
          db.createObjectStore("mascotas", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("movimientos")) {
          const movStore = db.createObjectStore("movimientos", { keyPath: "id" });
          movStore.createIndex("by_mes", "mes");
        }
        if (!db.objectStoreNames.contains("saldosIniciales")) {
          db.createObjectStore("saldosIniciales", { keyPath: "pk" });
        }
        if (!db.objectStoreNames.contains("meta")) {
          db.createObjectStore("meta", { keyPath: "key" });
        }
      },
    });
  }

  private get conn(): IDBPDatabase<DogwalksDB> {
    if (!this.db) {
      throw new Error("LocalStore not opened. Call open() first.");
    }
    return this.db;
  }

  // ── Clientes ──────────────────────────────────────────────────────────────

  async putCliente(cliente: Cliente): Promise<void> {
    await this.conn.put("clientes", cliente);
  }

  async getCliente(id: string): Promise<Cliente | undefined> {
    return this.conn.get("clientes", id);
  }

  async getClientes(): Promise<Cliente[]> {
    return this.conn.getAll("clientes");
  }

  async clearClientes(): Promise<void> {
    await this.conn.clear("clientes");
  }

  // ── Mascotas ──────────────────────────────────────────────────────────────

  async putMascota(mascota: Mascota): Promise<void> {
    await this.conn.put("mascotas", mascota);
  }

  async getMascota(id: string): Promise<Mascota | undefined> {
    return this.conn.get("mascotas", id);
  }

  async getMascotas(): Promise<Mascota[]> {
    return this.conn.getAll("mascotas");
  }

  async clearMascotas(): Promise<void> {
    await this.conn.clear("mascotas");
  }

  // ── Movimientos ───────────────────────────────────────────────────────────

  async putMovimiento(movimiento: Movimiento): Promise<void> {
    const stored: StoredMovimiento = { ...movimiento, mes: mesDe(movimiento.fechaHora) };
    await this.conn.put("movimientos", stored);
  }

  async getMovimientos(): Promise<Movimiento[]> {
    const all = await this.conn.getAll("movimientos");
    return all.map(stripMes);
  }

  async getMovimientosPorMes(mes: string): Promise<Movimiento[]> {
    const stored = await this.conn.getAllFromIndex("movimientos", "by_mes", mes);
    return stored.map(stripMes);
  }

  async clearMovimientos(): Promise<void> {
    await this.conn.clear("movimientos");
  }

  // ── Saldos Iniciales ──────────────────────────────────────────────────────

  async putSaldoInicial(saldo: SaldoInicial): Promise<void> {
    const pk: SaldoInicialKey = saldoKey(saldo.mes, saldo.clienteId);
    await this.conn.put("saldosIniciales", { ...saldo, pk });
  }

  async getSaldosIniciales(): Promise<SaldoInicial[]> {
    const all = await this.conn.getAll("saldosIniciales");
    return all.map(({ mes, clienteId, horasIniciales }) => ({
      mes,
      clienteId,
      horasIniciales,
    }));
  }

  async clearSaldosIniciales(): Promise<void> {
    await this.conn.clear("saldosIniciales");
  }

  // ── Sync cursor (modifiedTime + mes + lastRow) ────────────────────────────

  async getSyncCursor(): Promise<{ modifiedTime: string; mes: string; lastRow: number } | undefined> {
    const record = await this.conn.get("meta", "syncCursor");
    if (!record) return undefined;
    try {
      return JSON.parse(record.value) as { modifiedTime: string; mes: string; lastRow: number };
    } catch {
      return undefined;
    }
  }

  async setSyncCursor(cursor: { modifiedTime: string; mes: string; lastRow: number }): Promise<void> {
    await this.conn.put("meta", { key: "syncCursor", value: JSON.stringify(cursor) });
  }

  async clearSyncCursor(): Promise<void> {
    await this.conn.delete("meta", "syncCursor");
  }

  // ── Clientes con link (public snapshot set) ───────────────────────────────

  private async getClientesConLinkSet(): Promise<Set<string>> {
    const record = await this.conn.get("meta", "clientesConLink");
    if (!record) return new Set();
    try {
      return new Set(JSON.parse(record.value) as string[]);
    } catch {
      return new Set();
    }
  }

  async getClientesConLink(): Promise<string[]> {
    const set = await this.getClientesConLinkSet();
    return [...set];
  }

  async addClienteConLink(id: string): Promise<void> {
    const set = await this.getClientesConLinkSet();
    set.add(id);
    await this.conn.put("meta", { key: "clientesConLink", value: JSON.stringify([...set]) });
  }

  // ── Active walks (localStorage) ───────────────────────────────────────────

  getActiveWalks(): ActiveWalk[] {
    const raw = localStorage.getItem(LS_ACTIVE_WALKS_KEY);
    if (!raw) return [];
    try {
      return JSON.parse(raw) as ActiveWalk[];
    } catch {
      return [];
    }
  }

  setActiveWalk(walk: ActiveWalk): void {
    const walks = this.getActiveWalks().filter((w) => w.id !== walk.id);
    walks.push(walk);
    localStorage.setItem(LS_ACTIVE_WALKS_KEY, JSON.stringify(walks));
  }

  clearActiveWalk(id: string): void {
    const walks = this.getActiveWalks().filter((w) => w.id !== id);
    localStorage.setItem(LS_ACTIVE_WALKS_KEY, JSON.stringify(walks));
  }

  clearActiveWalks(): void {
    localStorage.removeItem(LS_ACTIVE_WALKS_KEY);
  }
}
