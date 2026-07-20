import type { EstadoCuenta, ISODateTime, Movimiento } from "@/domain/types";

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
