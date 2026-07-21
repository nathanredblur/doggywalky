import { describe, expect, it } from "vitest";
import {
  decimalAHorasMinutos,
  formatearDuracion,
  horasMinutosADecimal,
} from "@/domain/tiempo";

const MS_MIN = 60_000;
const MS_HORA = 3_600_000;

describe("formatearDuracion", () => {
  it("menos de un minuto => '0 min'", () => {
    expect(formatearDuracion(30_000)).toBe("0 min");
  });

  it("0 ms => '0 min'", () => {
    expect(formatearDuracion(0)).toBe("0 min");
  });

  it("solo minutos => 'X min'", () => {
    expect(formatearDuracion(30 * MS_MIN)).toBe("30 min");
  });

  it("59 min => '59 min'", () => {
    expect(formatearDuracion(59 * MS_MIN)).toBe("59 min");
  });

  it("hora exacta => 'Xh' sin minutos", () => {
    expect(formatearDuracion(MS_HORA)).toBe("1h");
  });

  it("horas y minutos => 'Xh Y min'", () => {
    expect(formatearDuracion(2 * MS_HORA + 30 * MS_MIN)).toBe("2h 30 min");
  });

  it("trunca segundos sobrantes al minuto", () => {
    expect(formatearDuracion(2 * MS_HORA + 30 * MS_MIN + 45_000)).toBe("2h 30 min");
  });

  it("negativo => '0 min'", () => {
    expect(formatearDuracion(-5000)).toBe("0 min");
  });
});

describe("horasMinutosADecimal", () => {
  it("0h 30min => 0.5", () => {
    expect(horasMinutosADecimal(0, 30)).toBe(0.5);
  });

  it("1h 15min => 1.25", () => {
    expect(horasMinutosADecimal(1, 15)).toBe(1.25);
  });

  it("1h 0min => 1", () => {
    expect(horasMinutosADecimal(1, 0)).toBe(1);
  });

  it("0h 0min => 0", () => {
    expect(horasMinutosADecimal(0, 0)).toBe(0);
  });

  it("NaN horas => trata como 0", () => {
    expect(horasMinutosADecimal(NaN, 30)).toBe(0.5);
  });

  it("NaN minutos => trata como 0", () => {
    expect(horasMinutosADecimal(2, NaN)).toBe(2);
  });

  it("valores negativos => se tratan como 0", () => {
    expect(horasMinutosADecimal(-1, -10)).toBe(0);
  });
});

describe("decimalAHorasMinutos", () => {
  it("0.5 => {horas: 0, minutos: 30}", () => {
    expect(decimalAHorasMinutos(0.5)).toEqual({ horas: 0, minutos: 30 });
  });

  it("1.5 => {horas: 1, minutos: 30}", () => {
    expect(decimalAHorasMinutos(1.5)).toEqual({ horas: 1, minutos: 30 });
  });

  it("1.25 => {horas: 1, minutos: 15}", () => {
    expect(decimalAHorasMinutos(1.25)).toEqual({ horas: 1, minutos: 15 });
  });

  it("1 => {horas: 1, minutos: 0}", () => {
    expect(decimalAHorasMinutos(1)).toEqual({ horas: 1, minutos: 0 });
  });

  it("0 => {horas: 0, minutos: 0}", () => {
    expect(decimalAHorasMinutos(0)).toEqual({ horas: 0, minutos: 0 });
  });

  it("0.1 => {horas: 0, minutos: 6} (redondeo, no 5.999)", () => {
    expect(decimalAHorasMinutos(0.1)).toEqual({ horas: 0, minutos: 6 });
  });

  it("redondea al minuto más cercano: 0.008h => 0 min", () => {
    expect(decimalAHorasMinutos(0.008)).toEqual({ horas: 0, minutos: 0 });
  });

  it("59min + rondeo hacia arriba pasa a la siguiente hora", () => {
    // 0.999h = 59.94min => redondea a 60 => {1, 0}
    expect(decimalAHorasMinutos(0.999)).toEqual({ horas: 1, minutos: 0 });
  });

  it("NaN => {horas: 0, minutos: 0}", () => {
    expect(decimalAHorasMinutos(NaN)).toEqual({ horas: 0, minutos: 0 });
  });

  it("negativo => {horas: 0, minutos: 0}", () => {
    expect(decimalAHorasMinutos(-1)).toEqual({ horas: 0, minutos: 0 });
  });
});

describe("round-trip", () => {
  it("decimal -> horas/minutos -> decimal preserva cuartos de hora", () => {
    for (const d of [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2]) {
      const { horas, minutos } = decimalAHorasMinutos(d);
      expect(horasMinutosADecimal(horas, minutos)).toBe(d);
    }
  });
});
