import { describe, it, expect } from "vitest";
import type { Cliente, Mascota, SaldoInicial, Movimiento } from "@/domain/types";
import {
  clienteAFila,
  filaACliente,
  mascotaAFila,
  filaAMascota,
  saldoInicialAFila,
  filaASaldoInicial,
  movimientoAFila,
  filaAMovimiento,
} from "@/google/rowMapping";

// ── Cliente ───────────────────────────────────────────────────────────────────

describe("Cliente row mapping", () => {
  const full: Cliente = {
    id: "c1",
    nombre: "Ana García",
    telefono: "+54 11 1234-5678",
    telefono2: "+54 11 8765-4321",
    notas: "Prefiere mañanas",
    activo: true,
    creadoEn: "2026-01-15T09:00:00Z",
  };

  const minimal: Cliente = {
    id: "c2",
    nombre: "Bob",
    activo: false,
    creadoEn: "2026-02-01T00:00:00Z",
  };

  it("round-trips a full cliente", () => {
    expect(filaACliente(clienteAFila(full))).toEqual(full);
  });

  it("round-trips a minimal cliente (no optional fields)", () => {
    expect(filaACliente(clienteAFila(minimal))).toEqual(minimal);
  });

  it("serializes activo=true as TRUE", () => {
    expect(clienteAFila(full)[4]).toBe("TRUE");
  });

  it("serializes activo=false as FALSE", () => {
    expect(clienteAFila(minimal)[4]).toBe("FALSE");
  });

  it("serializes missing telefono as empty string", () => {
    expect(clienteAFila(minimal)[2]).toBe("");
  });

  it("serializes missing notas as empty string", () => {
    expect(clienteAFila(minimal)[3]).toBe("");
  });

  it("serializes telefono2 in the 7th column", () => {
    expect(clienteAFila(full)[6]).toBe("+54 11 8765-4321");
    expect(clienteAFila(minimal)[6]).toBe("");
  });

  it("parses a legacy 6-column row (no telefono2) without error", () => {
    const legacy = ["c1", "Ana García", "+54 11 1234-5678", "Nota", "TRUE", "2026-01-15T09:00:00Z"];
    const parsed = filaACliente(legacy);
    expect(parsed?.telefono2).toBeUndefined();
    expect(parsed?.telefono).toBe("+54 11 1234-5678");
  });

  it("returns null for a too-short row", () => {
    expect(filaACliente(["c1", "nombre"])).toBeNull();
  });

  it("returns null for an empty row", () => {
    expect(filaACliente([])).toBeNull();
  });

  it("returns null when id is empty", () => {
    expect(filaACliente(["", "Ana", "", "", "TRUE", "2026-01-01T00:00:00Z"])).toBeNull();
  });

  it("returns null when nombre is empty", () => {
    expect(filaACliente(["c1", "", "", "", "TRUE", "2026-01-01T00:00:00Z"])).toBeNull();
  });

  it("does not set telefono key when value is empty", () => {
    const result = filaACliente(clienteAFila(minimal));
    expect(result).not.toBeNull();
    expect("telefono" in result!).toBe(false);
  });

  it("does not set notas key when value is empty", () => {
    const result = filaACliente(clienteAFila(minimal));
    expect(result).not.toBeNull();
    expect("notas" in result!).toBe(false);
  });
});

// ── Mascota ───────────────────────────────────────────────────────────────────

describe("Mascota row mapping", () => {
  const full: Mascota = {
    id: "m1",
    clienteId: "c1",
    nombre: "Firulais",
    notas: "Le gusta correr",
    activa: true,
    creadoEn: "2026-03-10T08:00:00Z",
  };

  const minimal: Mascota = {
    id: "m2",
    clienteId: "c2",
    nombre: "Luna",
    activa: false,
    creadoEn: "2026-04-01T00:00:00Z",
  };

  it("round-trips a full mascota", () => {
    expect(filaAMascota(mascotaAFila(full))).toEqual(full);
  });

  it("round-trips a minimal mascota", () => {
    expect(filaAMascota(mascotaAFila(minimal))).toEqual(minimal);
  });

  it("serializes activa=true as TRUE", () => {
    expect(mascotaAFila(full)[4]).toBe("TRUE");
  });

  it("serializes activa=false as FALSE", () => {
    expect(mascotaAFila(minimal)[4]).toBe("FALSE");
  });

  it("returns null for too-short row", () => {
    expect(filaAMascota(["m1"])).toBeNull();
  });

  it("returns null when id is empty", () => {
    expect(filaAMascota(["", "c1", "Luna", "", "TRUE", "2026-01-01T00:00:00Z"])).toBeNull();
  });

  it("does not set notas key when value is empty", () => {
    const result = filaAMascota(mascotaAFila(minimal));
    expect(result).not.toBeNull();
    expect("notas" in result!).toBe(false);
  });
});

// ── SaldoInicial ──────────────────────────────────────────────────────────────

describe("SaldoInicial row mapping", () => {
  const saldo: SaldoInicial = {
    mes: "2026-07",
    clienteId: "c1",
    horasIniciales: 10.5,
  };

  it("round-trips a saldo inicial", () => {
    expect(filaASaldoInicial(saldoInicialAFila(saldo))).toEqual(saldo);
  });

  it("serializes horasIniciales as a string", () => {
    expect(typeof saldoInicialAFila(saldo)[2]).toBe("string");
  });

  it("returns null for too-short row", () => {
    expect(filaASaldoInicial(["2026-07", "c1"])).toBeNull();
  });

  it("returns null when mes is empty", () => {
    expect(filaASaldoInicial(["", "c1", "10"])).toBeNull();
  });

  it("returns null when horas is not numeric", () => {
    expect(filaASaldoInicial(["2026-07", "c1", "not-a-number"])).toBeNull();
  });

  it("returns null when horas is empty string", () => {
    expect(filaASaldoInicial(["2026-07", "c1", ""])).toBeNull();
  });
});

// ── Movimiento ────────────────────────────────────────────────────────────────

describe("Movimiento row mapping — horas_agregadas", () => {
  const mov: Movimiento = {
    id: "mv1",
    fechaHora: "2026-07-01T10:00:00Z",
    tipo: "horas_agregadas",
    clienteId: "c1",
    horas: 5,
    detalle: "Pago inicial",
    dispositivo: "iphone",
  };

  it("round-trips horas_agregadas", () => {
    expect(filaAMovimiento(movimientoAFila(mov))).toEqual(mov);
  });

  it("does not set mascotaId when absent", () => {
    const result = filaAMovimiento(movimientoAFila(mov));
    expect(result).not.toBeNull();
    expect("mascotaId" in result!).toBe(false);
  });

  it("does not set inicio when absent", () => {
    const result = filaAMovimiento(movimientoAFila(mov));
    expect(result).not.toBeNull();
    expect("inicio" in result!).toBe(false);
  });

  it("does not set fin when absent", () => {
    const result = filaAMovimiento(movimientoAFila(mov));
    expect(result).not.toBeNull();
    expect("fin" in result!).toBe(false);
  });
});

describe("Movimiento row mapping — paseo", () => {
  const paseo: Movimiento = {
    id: "mv2",
    fechaHora: "2026-07-05T09:00:00Z",
    tipo: "paseo",
    clienteId: "c1",
    mascotaId: "m1",
    inicio: "2026-07-05T09:00:00Z",
    fin: "2026-07-05T10:00:00Z",
    horas: 1,
    detalle: "Parque",
    dispositivo: "android",
  };

  it("round-trips a paseo", () => {
    expect(filaAMovimiento(movimientoAFila(paseo))).toEqual(paseo);
  });

  it("preserves mascotaId", () => {
    const result = filaAMovimiento(movimientoAFila(paseo));
    expect(result?.mascotaId).toBe("m1");
  });

  it("preserves inicio and fin", () => {
    const result = filaAMovimiento(movimientoAFila(paseo));
    expect(result?.inicio).toBe("2026-07-05T09:00:00Z");
    expect(result?.fin).toBe("2026-07-05T10:00:00Z");
  });
});

describe("Movimiento row mapping — ajuste", () => {
  const ajuste: Movimiento = {
    id: "mv3",
    fechaHora: "2026-07-10T14:00:00Z",
    tipo: "ajuste",
    clienteId: "c2",
    horas: -2,
    detalle: "Corrección",
  };

  it("round-trips an ajuste", () => {
    expect(filaAMovimiento(movimientoAFila(ajuste))).toEqual(ajuste);
  });

  it("handles negative horas", () => {
    const result = filaAMovimiento(movimientoAFila(ajuste));
    expect(result?.horas).toBe(-2);
  });

  it("does not set dispositivo key when absent", () => {
    const result = filaAMovimiento(movimientoAFila(ajuste));
    expect(result).not.toBeNull();
    expect("dispositivo" in result!).toBe(false);
  });
});

describe("Movimiento row mapping — anulado", () => {
  const anulado: Movimiento = {
    id: "mv4",
    fechaHora: "2026-07-12T10:00:00Z",
    tipo: "paseo",
    clienteId: "c1",
    mascotaId: "m1",
    inicio: "2026-07-12T10:00:00Z",
    fin: "2026-07-12T11:00:00Z",
    horas: -1,
    dispositivo: "iphone",
    anulado: true,
  };

  it("round-trips an anulado movimiento", () => {
    expect(filaAMovimiento(movimientoAFila(anulado))).toEqual(anulado);
  });

  it("serializes anulado=true as TRUE in the 11th column", () => {
    expect(movimientoAFila(anulado)[10]).toBe("TRUE");
  });

  it("serializes anulado=false/absent as FALSE in the 11th column", () => {
    const activo: Movimiento = {
      id: "mv5",
      fechaHora: "2026-07-01T10:00:00Z",
      tipo: "horas_agregadas",
      clienteId: "c1",
      horas: 5,
    };
    expect(movimientoAFila(activo)[10]).toBe("FALSE");
  });

  it("does not set anulado key for an active movimiento", () => {
    const activo: Movimiento = {
      id: "mv5",
      fechaHora: "2026-07-01T10:00:00Z",
      tipo: "horas_agregadas",
      clienteId: "c1",
      horas: 5,
    };
    const result = filaAMovimiento(movimientoAFila(activo));
    expect(result).not.toBeNull();
    expect("anulado" in result!).toBe(false);
  });

  it("parses an old 10-column row as anulado=false (no key set)", () => {
    const oldRow = [
      "mv1",
      "2026-07-01T10:00:00Z",
      "horas_agregadas",
      "c1",
      "",
      "",
      "",
      "5",
      "",
      "",
    ];
    const result = filaAMovimiento(oldRow);
    expect(result).not.toBeNull();
    expect("anulado" in result!).toBe(false);
  });

  it("treats an empty 11th column as anulado=false", () => {
    const row = [
      "mv1",
      "2026-07-01T10:00:00Z",
      "horas_agregadas",
      "c1",
      "",
      "",
      "",
      "5",
      "",
      "",
      "",
    ];
    const result = filaAMovimiento(row);
    expect(result).not.toBeNull();
    expect("anulado" in result!).toBe(false);
  });
});

describe("Movimiento row mapping — invalid rows", () => {
  it("returns null for empty row", () => {
    expect(filaAMovimiento([])).toBeNull();
  });

  it("returns null for too-short row", () => {
    expect(filaAMovimiento(["mv1", "2026-07-01T10:00:00Z", "paseo"])).toBeNull();
  });

  it("returns null when id is empty", () => {
    const row = [
      "",
      "2026-07-01T10:00:00Z",
      "horas_agregadas",
      "c1",
      "",
      "",
      "",
      "1",
      "",
      "",
    ];
    expect(filaAMovimiento(row)).toBeNull();
  });

  it("returns null when tipo is unknown", () => {
    const row = [
      "mv1",
      "2026-07-01T10:00:00Z",
      "desconocido",
      "c1",
      "",
      "",
      "",
      "1",
      "",
      "",
    ];
    expect(filaAMovimiento(row)).toBeNull();
  });

  it("returns null when horas is non-numeric", () => {
    const row = [
      "mv1",
      "2026-07-01T10:00:00Z",
      "horas_agregadas",
      "c1",
      "",
      "",
      "",
      "bad",
      "",
      "",
    ];
    expect(filaAMovimiento(row)).toBeNull();
  });

  it("returns null when clienteId is empty", () => {
    const row = [
      "mv1",
      "2026-07-01T10:00:00Z",
      "horas_agregadas",
      "",
      "",
      "",
      "",
      "1",
      "",
      "",
    ];
    expect(filaAMovimiento(row)).toBeNull();
  });
});
