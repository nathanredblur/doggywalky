import { describe, expect, it } from "vitest";
import { consumoPaseo, estadoCuenta, saldoCliente } from "@/domain/saldo";
import type { Movimiento } from "@/domain/types";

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

describe("consumoPaseo", () => {
  it("1h exacta => 1", () => {
    const inicio = "2026-07-01T10:00:00Z";
    const fin = "2026-07-01T11:00:00Z";
    expect(consumoPaseo(inicio, fin)).toBe(1);
  });

  it("90min => 1 (topado a 1h por defecto)", () => {
    const inicio = "2026-07-01T10:00:00Z";
    const fin = "2026-07-01T11:30:00Z";
    expect(consumoPaseo(inicio, fin)).toBe(1);
  });

  it("30min => 0.5", () => {
    const inicio = "2026-07-01T10:00:00Z";
    const fin = "2026-07-01T10:30:00Z";
    expect(consumoPaseo(inicio, fin)).toBe(0.5);
  });

  it("tope configurable 1.5 con 2h => 1.5", () => {
    const inicio = "2026-07-01T10:00:00Z";
    const fin = "2026-07-01T12:00:00Z";
    expect(consumoPaseo(inicio, fin, 1.5)).toBe(1.5);
  });

  it("fin antes de inicio => 0", () => {
    const inicio = "2026-07-01T11:00:00Z";
    const fin = "2026-07-01T10:00:00Z";
    expect(consumoPaseo(inicio, fin)).toBe(0);
  });
});

describe("saldoCliente", () => {
  it("[+30, paseo -1] on 0 => 29", () => {
    const movs: Movimiento[] = [
      mov({ tipo: "horas_agregadas", horas: 30 }),
      mov({ tipo: "paseo", horas: -1 }),
    ];
    expect(saldoCliente(0, movs)).toBe(29);
  });

  it("inicial 5 con paseo -2 => 3", () => {
    const movs: Movimiento[] = [mov({ tipo: "paseo", horas: -2 })];
    expect(saldoCliente(5, movs)).toBe(3);
  });
});

describe("estadoCuenta", () => {
  it("-0.5 => mora", () => {
    expect(estadoCuenta(-0.5)).toBe("mora");
  });

  it("0 => al_dia", () => {
    expect(estadoCuenta(0)).toBe("al_dia");
  });

  it("3 => al_dia", () => {
    expect(estadoCuenta(3)).toBe("al_dia");
  });
});
