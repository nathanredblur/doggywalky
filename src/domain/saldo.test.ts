import { describe, expect, it } from "vitest";
import {
  construirSnapshot,
  consumoPaseo,
  estadoCuenta,
  saldoCliente,
} from "@/domain/saldo";
import { mov } from "@/domain/test-utils";
import type { Cliente, Mascota, Movimiento } from "@/domain/types";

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

  it("lista vacía => devuelve el inicial", () => {
    expect(saldoCliente(7, [])).toBe(7);
  });

  it("movimiento tipo ajuste (+2) se suma correctamente", () => {
    const movs: Movimiento[] = [mov({ tipo: "ajuste", horas: 2 })];
    expect(saldoCliente(3, movs)).toBe(5);
  });

  it("excluye movimientos anulados de la suma", () => {
    const movs: Movimiento[] = [
      mov({ tipo: "horas_agregadas", horas: 30 }),
      mov({ tipo: "paseo", horas: -1, anulado: true }),
    ];
    expect(saldoCliente(0, movs)).toBe(30);
  });

  it("anulado=false se suma normalmente", () => {
    const movs: Movimiento[] = [mov({ tipo: "paseo", horas: -2, anulado: false })];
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

describe("construirSnapshot", () => {
  const cliente: Cliente = {
    id: "c1",
    nombre: "Ana García",
    activo: true,
    creadoEn: "2026-01-01T00:00:00Z",
  };

  it("retorna los 10 movimientos más recientes en orden descendente", () => {
    const movs: Movimiento[] = Array.from({ length: 12 }, (_, i) =>
      mov({
        tipo: "horas_agregadas",
        horas: 1,
        fechaHora: `2026-07-${String(i + 1).padStart(2, "0")}T10:00:00Z`,
      }),
    );
    const ahora = "2026-07-20T12:00:00Z";
    const snapshot = construirSnapshot(cliente, 12, movs, ahora, []);

    expect(snapshot.movimientosRecientes).toHaveLength(10);
    // newest first: july 12 > july 11 > ... > july 3
    expect(snapshot.movimientosRecientes[0]?.fechaHora).toBe("2026-07-12T10:00:00Z");
    expect(snapshot.movimientosRecientes[9]?.fechaHora).toBe("2026-07-03T10:00:00Z");
  });

  it("estado refleja el signo del saldo", () => {
    const ahora = "2026-07-20T12:00:00Z";
    const snapshotMora = construirSnapshot(cliente, -1, [], ahora, []);
    expect(snapshotMora.estado).toBe("mora");

    const snapshotAlDia = construirSnapshot(cliente, 5, [], ahora, []);
    expect(snapshotAlDia.estado).toBe("al_dia");
  });

  it("actualizadoEn es el ahora pasado", () => {
    const ahora = "2026-07-20T15:30:00Z";
    const snapshot = construirSnapshot(cliente, 0, [], ahora, []);
    expect(snapshot.actualizadoEn).toBe(ahora);
  });

  it("nombre viene del cliente", () => {
    const ahora = "2026-07-20T12:00:00Z";
    const snapshot = construirSnapshot(cliente, 0, [], ahora, []);
    expect(snapshot.nombre).toBe("Ana García");
  });

  it("excluye movimientos anulados de movimientosRecientes", () => {
    const activo = mov({
      tipo: "horas_agregadas",
      horas: 1,
      fechaHora: "2026-07-10T10:00:00Z",
    });
    const anulado = mov({
      tipo: "paseo",
      horas: -1,
      anulado: true,
      fechaHora: "2026-07-11T10:00:00Z",
    });
    const ahora = "2026-07-20T12:00:00Z";
    const snapshot = construirSnapshot(cliente, 1, [activo, anulado], ahora, []);

    expect(snapshot.movimientosRecientes).toHaveLength(1);
    expect(snapshot.movimientosRecientes[0]?.id).toBe(activo.id);
  });

  const luna: Mascota = {
    id: "mas1",
    clienteId: "c1",
    nombre: "Luna",
    activa: true,
    creadoEn: "2026-01-01T00:00:00Z",
  };

  it("asigna mascotaNombre a un paseo cuyo mascotaId coincide", () => {
    const paseo = mov({
      tipo: "paseo",
      horas: -1,
      mascotaId: "mas1",
      fechaHora: "2026-07-10T10:00:00Z",
    });
    const ahora = "2026-07-20T12:00:00Z";
    const snapshot = construirSnapshot(cliente, 0, [paseo], ahora, [luna]);

    expect(snapshot.movimientosRecientes[0]?.mascotaNombre).toBe("Luna");
  });

  it("deja mascotaNombre sin asignar cuando no hay mascota coincidente", () => {
    const paseo = mov({
      tipo: "paseo",
      horas: -1,
      mascotaId: "otra",
      fechaHora: "2026-07-10T10:00:00Z",
    });
    const ahora = "2026-07-20T12:00:00Z";
    const snapshot = construirSnapshot(cliente, 0, [paseo], ahora, [luna]);

    expect(snapshot.movimientosRecientes[0]?.mascotaNombre).toBeUndefined();
  });

  it("no asigna mascotaNombre a horas_agregadas", () => {
    const carga = mov({
      tipo: "horas_agregadas",
      horas: 5,
      mascotaId: "mas1",
      fechaHora: "2026-07-10T10:00:00Z",
    });
    const ahora = "2026-07-20T12:00:00Z";
    const snapshot = construirSnapshot(cliente, 5, [carga], ahora, [luna]);

    expect(snapshot.movimientosRecientes[0]?.mascotaNombre).toBeUndefined();
  });
});
