import { describe, expect, it } from "vitest";
import { consumoPaseo } from "@/domain/saldo";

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
