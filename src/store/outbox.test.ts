import { describe, it, expect } from "vitest";
import { Outbox } from "@/store/outbox";
import type { Operacion } from "@/domain/types";

// Each test gets a unique DB name to guarantee isolation. Reopen tests pass
// the same name to both instances.

function makeOp(overrides?: Partial<Operacion & { tipo: "crear_cliente" }>): Operacion {
  return {
    id: crypto.randomUUID(),
    tipo: "crear_cliente",
    payload: {
      id: crypto.randomUUID(),
      nombre: "Test",
      activo: true,
      creadoEn: "2026-07-01T10:00:00Z",
    },
    ...overrides,
  } as Operacion;
}

describe("Outbox – enqueue and pending", () => {
  it("enqueue persists an operation", async () => {
    const outbox = new Outbox(`ob-${crypto.randomUUID()}`);
    await outbox.open();
    const op = makeOp();
    await outbox.enqueue(op);
    const ops = await outbox.pending();
    expect(ops).toHaveLength(1);
    expect(ops[0]?.id).toBe(op.id);
  });

  it("pending returns operations in FIFO order", async () => {
    const outbox = new Outbox(`ob-${crypto.randomUUID()}`);
    await outbox.open();

    const op1 = makeOp();
    const op2 = makeOp();
    const op3 = makeOp();
    await outbox.enqueue(op1);
    await outbox.enqueue(op2);
    await outbox.enqueue(op3);

    const ops = await outbox.pending();
    expect(ops).toHaveLength(3);
    expect(ops[0]?.id).toBe(op1.id);
    expect(ops[1]?.id).toBe(op2.id);
    expect(ops[2]?.id).toBe(op3.id);
  });

  it("pending returns empty array when queue is empty", async () => {
    const outbox = new Outbox(`ob-${crypto.randomUUID()}`);
    await outbox.open();
    const ops = await outbox.pending();
    expect(ops).toEqual([]);
  });
});

describe("Outbox – dedupe by operation id", () => {
  it("enqueueing an op whose id already exists does NOT create a duplicate", async () => {
    const outbox = new Outbox(`ob-${crypto.randomUUID()}`);
    await outbox.open();

    const op = makeOp();
    await outbox.enqueue(op);
    await outbox.enqueue(op); // same id
    // A second enqueue of the same id should not add a second entry
    const ops = await outbox.pending();
    expect(ops).toHaveLength(1);
    expect(ops[0]?.id).toBe(op.id);
  });

  it("re-enqueueing with same id but different payload does NOT add duplicate", async () => {
    const outbox = new Outbox(`ob-${crypto.randomUUID()}`);
    await outbox.open();

    const sharedId = crypto.randomUUID();
    const op1 = makeOp() as Extract<Operacion, { tipo: "crear_cliente" }>;
    const op1WithId: Operacion = { ...op1, id: sharedId };
    const op2WithId: Operacion = { ...op1, id: sharedId, tipo: "actualizar_cliente" };

    await outbox.enqueue(op1WithId);
    await outbox.enqueue(op2WithId);
    const ops = await outbox.pending();
    expect(ops).toHaveLength(1);
  });
});

describe("Outbox – NEGATIVE dedupe test (no content-based dedupe)", () => {
  it("two ops with different ids but identical payload BOTH remain", async () => {
    const outbox = new Outbox(`ob-${crypto.randomUUID()}`);
    await outbox.open();

    const sharedPayload = {
      id: crypto.randomUUID(),
      nombre: "Same",
      activo: true,
      creadoEn: "2026-07-01T10:00:00Z",
    };
    const op1: Operacion = {
      id: crypto.randomUUID(),
      tipo: "crear_cliente",
      payload: sharedPayload,
    };
    const op2: Operacion = {
      id: crypto.randomUUID(), // different id!
      tipo: "crear_cliente",
      payload: sharedPayload, // identical payload
    };

    await outbox.enqueue(op1);
    await outbox.enqueue(op2);
    const ops = await outbox.pending();
    // No content-based dedupe — both must be present
    expect(ops).toHaveLength(2);
    const ids = ops.map((o) => o.id);
    expect(ids).toContain(op1.id);
    expect(ids).toContain(op2.id);
  });
});

describe("Outbox – markSynced", () => {
  it("markSynced removes the operation from pending", async () => {
    const outbox = new Outbox(`ob-${crypto.randomUUID()}`);
    await outbox.open();

    const op1 = makeOp();
    const op2 = makeOp();
    await outbox.enqueue(op1);
    await outbox.enqueue(op2);
    await outbox.markSynced(op1.id);

    const ops = await outbox.pending();
    expect(ops).toHaveLength(1);
    expect(ops[0]?.id).toBe(op2.id);
  });

  it("markSynced on nonexistent id is a no-op", async () => {
    const outbox = new Outbox(`ob-${crypto.randomUUID()}`);
    await outbox.open();

    const op = makeOp();
    await outbox.enqueue(op);
    await outbox.markSynced("nonexistent");

    const ops = await outbox.pending();
    expect(ops).toHaveLength(1);
  });

  it("markSynced removes only the target, FIFO order preserved for remaining", async () => {
    const outbox = new Outbox(`ob-${crypto.randomUUID()}`);
    await outbox.open();

    const op1 = makeOp();
    const op2 = makeOp();
    const op3 = makeOp();
    await outbox.enqueue(op1);
    await outbox.enqueue(op2);
    await outbox.enqueue(op3);
    await outbox.markSynced(op2.id);

    const ops = await outbox.pending();
    expect(ops).toHaveLength(2);
    expect(ops[0]?.id).toBe(op1.id);
    expect(ops[1]?.id).toBe(op3.id);
  });

  it("FIFO order is correct after interleaved enqueue and markSynced", async () => {
    // Ensures orden is monotonically increasing even after deletions.
    const outbox = new Outbox(`ob-${crypto.randomUUID()}`);
    await outbox.open();

    const op1 = makeOp();
    const op2 = makeOp();
    const op3 = makeOp();
    await outbox.enqueue(op1);
    await outbox.enqueue(op2);
    await outbox.markSynced(op1.id); // removes op1; op2 still has orden=2
    await outbox.enqueue(op3); // must get orden > 2, not collide with op2

    const ops = await outbox.pending();
    expect(ops).toHaveLength(2);
    expect(ops[0]?.id).toBe(op2.id); // op2 enqueued before op3
    expect(ops[1]?.id).toBe(op3.id);
  });
});

describe("Outbox – clear", () => {
  it("clear() elimina todas las operaciones pendientes", async () => {
    const outbox = new Outbox(`ob-${crypto.randomUUID()}`);
    await outbox.open();
    await outbox.enqueue({
      id: "1",
      tipo: "crear_cliente",
      payload: { id: "c1", nombre: "A", activo: true, creadoEn: "2026-01-01T00:00:00.000Z" },
    });
    await outbox.enqueue({
      id: "2",
      tipo: "crear_cliente",
      payload: { id: "c2", nombre: "B", activo: true, creadoEn: "2026-01-01T00:00:00.000Z" },
    });
    expect(await outbox.pending()).toHaveLength(2);
    await outbox.clear();
    expect(await outbox.pending()).toHaveLength(0);
  });
});

describe("Outbox – persistence across reopen", () => {
  it("pending operations survive reopen", async () => {
    const DB = `ob-reopen-${crypto.randomUUID()}`;
    const op1 = makeOp();
    const op2 = makeOp();

    const outbox1 = new Outbox(DB);
    await outbox1.open();
    await outbox1.enqueue(op1);
    await outbox1.enqueue(op2);

    const outbox2 = new Outbox(DB);
    await outbox2.open();
    const ops = await outbox2.pending();
    expect(ops).toHaveLength(2);
    // FIFO order must also survive reopen
    expect(ops[0]?.id).toBe(op1.id);
    expect(ops[1]?.id).toBe(op2.id);
  });

  it("markSynced survives reopen: removed op stays gone", async () => {
    const DB = `ob-reopen-${crypto.randomUUID()}`;
    const op1 = makeOp();
    const op2 = makeOp();

    const outbox1 = new Outbox(DB);
    await outbox1.open();
    await outbox1.enqueue(op1);
    await outbox1.enqueue(op2);
    await outbox1.markSynced(op1.id);

    const outbox2 = new Outbox(DB);
    await outbox2.open();
    const ops = await outbox2.pending();
    expect(ops).toHaveLength(1);
    expect(ops[0]?.id).toBe(op2.id);
  });
});
