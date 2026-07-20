import type {
  Cliente,
  EstadoCuenta,
  ISODateTime,
  Movimiento,
  SnapshotCliente,
} from "@/domain/types";

const MS_POR_HORA = 3_600_000;

export function consumoPaseo(
  inicio: ISODateTime,
  fin: ISODateTime,
  topeHoras = 1,
): number {
  const ms = new Date(fin).getTime() - new Date(inicio).getTime();
  if (ms <= 0) return 0;
  return Math.min(ms / MS_POR_HORA, topeHoras);
}

export function saldoCliente(
  horasIniciales: number,
  movimientos: Movimiento[],
): number {
  return movimientos.reduce((acc, m) => acc + m.horas, horasIniciales);
}

export function estadoCuenta(saldo: number): EstadoCuenta {
  return saldo < 0 ? "mora" : "al_dia";
}

const MAX_RECIENTES = 10;

export function construirSnapshot(
  cliente: Cliente,
  saldo: number,
  movimientosRecientes: Movimiento[],
  ahora: ISODateTime,
): SnapshotCliente {
  const recientes = movimientosRecientes
    .toSorted((a, b) => (a.fechaHora < b.fechaHora ? 1 : a.fechaHora > b.fechaHora ? -1 : 0))
    .slice(0, MAX_RECIENTES);

  return {
    nombre: cliente.nombre,
    saldoHoras: saldo,
    estado: estadoCuenta(saldo),
    movimientosRecientes: recientes,
    actualizadoEn: ahora,
  };
}
