import { describe, expect, it } from "vitest";
import { mesDe, saldoInicialVigente, saldosCierre } from "@/domain/cierre";
import type { Movimiento, SaldoInicial } from "@/domain/types";

function mov(
  overrides: Partial<Movimiento> & { tipo: Movimiento["tipo"] },
): Movimiento {
  return {
    id: crypto.randomUUID(),
    fechaHora: "2026-07-01T10:00:00Z",
    clienteId: "c1",
    horas: 0,
    ...overrides,
  };
}

describe("mesDe", () => {
  it('extrae "2026-07" de un ISO timestamp', () => {
    expect(mesDe("2026-07-20T10:00:00Z")).toBe("2026-07");
  });
});

describe("saldosCierre", () => {
  it("incluye clientes con saldo inicial y clientes solo con movimientos", () => {
    const saldosIniciales: SaldoInicial[] = [
      { mes: "2026-07", clienteId: "c1", horasIniciales: 5 },
    ];
    const movimientos: Movimiento[] = [
      mov({ tipo: "paseo", clienteId: "c1", horas: -2, fechaHora: "2026-07-05T10:00:00Z" }),
      mov({ tipo: "horas_agregadas", clienteId: "c2", horas: 10, fechaHora: "2026-07-06T10:00:00Z" }),
    ];
    const result = saldosCierre("2026-07", saldosIniciales, movimientos);
    expect(result.get("c1")).toBe(3);
    expect(result.get("c2")).toBe(10);
  });

  it("ignora saldos iniciales y movimientos de otros meses", () => {
    const saldosIniciales: SaldoInicial[] = [
      { mes: "2026-06", clienteId: "c1", horasIniciales: 100 },
    ];
    const movimientos: Movimiento[] = [
      mov({ tipo: "horas_agregadas", clienteId: "c1", horas: 5, fechaHora: "2026-07-01T10:00:00Z" }),
    ];
    const result = saldosCierre("2026-07", saldosIniciales, movimientos);
    expect(result.get("c1")).toBe(5);
    expect(result.has("c1")).toBe(true);
  });
});

describe("saldoInicialVigente", () => {
  it("propaga desde mes base plegando movimientos intermedios", () => {
    // c1: saldo inicial 10 en 2026-05, paseo -1 en mayo, paseo -3 en junio
    // Para julio: toma el 10 de mayo, suma movs de mayo (base) + movs de junio (intermedio)
    // = 10 + (-1) + (-3) = 6
    const saldosIniciales: SaldoInicial[] = [
      { mes: "2026-05", clienteId: "c1", horasIniciales: 10 },
    ];
    const movimientos: Movimiento[] = [
      mov({ tipo: "paseo", clienteId: "c1", horas: -1, fechaHora: "2026-05-10T10:00:00Z" }),
      mov({ tipo: "paseo", clienteId: "c1", horas: -3, fechaHora: "2026-06-10T10:00:00Z" }),
    ];
    expect(saldoInicialVigente("c1", saldosIniciales, movimientos, "2026-07")).toBe(6);
  });

  it("sin datos => 0", () => {
    expect(saldoInicialVigente("cX", [], [], "2026-07")).toBe(0);
  });

  it("saldo inicial exactamente en el mes objetivo se usa directamente sin plegado", () => {
    // Si el saldo inicial es de julio mismo, no hay movs intermedios (from july to before july = nothing)
    const saldosIniciales: SaldoInicial[] = [
      { mes: "2026-07", clienteId: "c1", horasIniciales: 8 },
    ];
    const movimientos: Movimiento[] = [
      mov({ tipo: "paseo", clienteId: "c1", horas: -2, fechaHora: "2026-07-01T10:00:00Z" }),
    ];
    // saldoInicialVigente returns the initial balance rolled forward (without the objective month movs)
    // base month = july, no intermediate months before july -> result = 8
    expect(saldoInicialVigente("c1", saldosIniciales, movimientos, "2026-07")).toBe(8);
  });
});
