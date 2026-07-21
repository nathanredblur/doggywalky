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
  return movimientos.reduce(
    (acc, m) => (m.anulado === true ? acc : acc + m.horas),
    horasIniciales,
  );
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
    .filter((m) => m.anulado !== true)
    .toSorted((a, b) => b.fechaHora.localeCompare(a.fechaHora))
    .slice(0, MAX_RECIENTES);

  return {
    nombre: cliente.nombre,
    saldoHoras: saldo,
    estado: estadoCuenta(saldo),
    movimientosRecientes: recientes,
    actualizadoEn: ahora,
  };
}
