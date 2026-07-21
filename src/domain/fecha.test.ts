import { describe, expect, it } from "vitest";
import { formatearFecha, formatearFechaLarga } from "@/domain/fecha";

// Mediodía UTC: ninguna zona horaria lo corre a otro mes/año, así que las
// aserciones de mes/año son deterministas sin fijar TZ en el entorno de tests.
const ISO = "2026-07-21T12:00:00Z";

describe("formatearFecha", () => {
  it("usa el formato corto colombiano d/m/aaaa", () => {
    expect(formatearFecha(ISO)).toMatch(/^\d{1,2}\/\d{1,2}\/\d{4}$/);
  });

  it("incluye el año", () => {
    expect(formatearFecha(ISO)).toContain("2026");
  });
});

describe("formatearFechaLarga", () => {
  it("escribe el mes en español", () => {
    expect(formatearFechaLarga(ISO)).toContain("julio");
  });

  it("incluye día y año largos ('de 2026')", () => {
    expect(formatearFechaLarga(ISO)).toContain("de 2026");
  });
});
