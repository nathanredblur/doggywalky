import { openDB, type IDBPDatabase } from "idb";
import type { Operacion } from "@/domain/types";

// Internal stored shape — `orden` is an auto-assigned monotonic sequence
// number used for FIFO ordering. We derive it by reading the current max and
// incrementing, all inside a single readwrite transaction.
interface StoredOperacion {
  op: Operacion;
  orden: number;
}

interface OutboxDB {
  outbox: {
    key: string; // op.id
    value: StoredOperacion;
    indexes: { by_orden: number };
  };
}

export class Outbox {
  private db: IDBPDatabase<OutboxDB> | null = null;
  private readonly dbName: string;

  constructor(dbName = "dogwalks-outbox") {
    this.dbName = dbName;
  }

  async open(): Promise<void> {
    this.db = await openDB<OutboxDB>(this.dbName, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("outbox")) {
          const store = db.createObjectStore("outbox", { keyPath: "op.id" });
          store.createIndex("by_orden", "orden");
        }
      },
    });
  }

  private get conn(): IDBPDatabase<OutboxDB> {
    if (!this.db) {
      throw new Error("Outbox not opened. Call open() first.");
    }
    return this.db;
  }

  async enqueue(op: Operacion): Promise<void> {
    const tx = this.conn.transaction("outbox", "readwrite");
    const store = tx.objectStore("outbox");

    // Id-based dedupe: only add if not already present.
    const existing = await store.get(op.id);
    if (existing) {
      await tx.done;
      return;
    }

    // Derive next orden by reading the current maximum and incrementing.
    // This is safe inside a readwrite transaction (serialised by IDB).
    const idx = store.index("by_orden");
    const cursor = await idx.openCursor(null, "prev");
    const maxOrden = cursor?.value.orden ?? 0;
    await store.put({ op, orden: maxOrden + 1 });
    await tx.done;
  }

  async pending(): Promise<Operacion[]> {
    const stored = await this.conn.getAllFromIndex("outbox", "by_orden");
    return stored.map((s) => s.op);
  }

  async markSynced(id: string): Promise<void> {
    await this.conn.delete("outbox", id);
  }

  async clear(): Promise<void> {
    await this.conn.clear("outbox");
  }
}
