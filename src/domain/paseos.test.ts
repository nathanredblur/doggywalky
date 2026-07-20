import { describe, expect, it } from "vitest";
import {
  esPaseoActivo,
  paseosActivos,
  tienePaseoActivo,
} from "@/domain/paseos";
import type { Movimiento } from "@/domain/types";

function mov(overrides: Partial<Movimiento> & { tipo: Movimiento["tipo"] }): Movimiento {
  return {
    id: crypto.randomUUID(),
    fechaHora: "2026-07-01T10:00:00Z",
    clienteId: "c1",
    horas: 0,
    ...overrides,
  };
}

describe("esPaseoActivo", () => {
  it("paseo con inicio y sin fin => activo", () => {
    const m = mov({ tipo: "paseo", inicio: "2026-07-01T10:00:00Z" });
    expect(esPaseoActivo(m)).toBe(true);
  });

  it("paseo con inicio y fin => no activo", () => {
    const m = mov({
      tipo: "paseo",
      inicio: "2026-07-01T10:00:00Z",
      fin: "2026-07-01T11:00:00Z",
    });
    expect(esPaseoActivo(m)).toBe(false);
  });

  it("paseo sin inicio => no activo", () => {
    const m = mov({ tipo: "paseo" });
    expect(esPaseoActivo(m)).toBe(false);
  });

  it("horas_agregadas con inicio => no activo (tipo incorrecto)", () => {
    const m = mov({ tipo: "horas_agregadas", inicio: "2026-07-01T10:00:00Z" });
    expect(esPaseoActivo(m)).toBe(false);
  });
});

describe("paseosActivos", () => {
  it("filtra solo los paseos activos", () => {
    const activo = mov({ tipo: "paseo", inicio: "2026-07-01T10:00:00Z" });
    const cerrado = mov({
      tipo: "paseo",
      inicio: "2026-07-01T09:00:00Z",
      fin: "2026-07-01T10:00:00Z",
    });
    const horas = mov({ tipo: "horas_agregadas", horas: 5 });
    const result = paseosActivos([activo, cerrado, horas]);
    expect(result).toEqual([activo]);
  });

  it("lista vacía => vacío", () => {
    expect(paseosActivos([])).toEqual([]);
  });
});

describe("tienePaseoActivo", () => {
  it("mascota con paseo activo => true", () => {
    const mascotaId = crypto.randomUUID();
    const activo = mov({
      tipo: "paseo",
      mascotaId,
      inicio: "2026-07-01T10:00:00Z",
    });
    expect(tienePaseoActivo([activo], mascotaId)).toBe(true);
  });

  it("mascota con paseo cerrado => false", () => {
    const mascotaId = crypto.randomUUID();
    const cerrado = mov({
      tipo: "paseo",
      mascotaId,
      inicio: "2026-07-01T09:00:00Z",
      fin: "2026-07-01T10:00:00Z",
    });
    expect(tienePaseoActivo([cerrado], mascotaId)).toBe(false);
  });

  it("mascota diferente => false", () => {
    const mascotaId = crypto.randomUUID();
    const otraMascota = crypto.randomUUID();
    const activo = mov({
      tipo: "paseo",
      mascotaId,
      inicio: "2026-07-01T10:00:00Z",
    });
    expect(tienePaseoActivo([activo], otraMascota)).toBe(false);
  });
});
