import dayjs from "dayjs";
import type { ISODateTime, MonthKey, Movimiento, SaldoInicial } from "@/domain/types";

export function mesDe(fechaHora: ISODateTime): MonthKey {
  return dayjs(fechaHora).format("YYYY-MM");
}

export function saldosCierre(
  mes: MonthKey,
  saldosIniciales: SaldoInicial[],
  movimientos: Movimiento[],
): Map<string, number> {
  const result = new Map<string, number>();

  for (const si of saldosIniciales) {
    if (si.mes === mes) {
      result.set(si.clienteId, (result.get(si.clienteId) ?? 0) + si.horasIniciales);
    }
  }

  for (const m of movimientos) {
    if (m.anulado === true) continue;
    if (mesDe(m.fechaHora) === mes) {
      result.set(m.clienteId, (result.get(m.clienteId) ?? 0) + m.horas);
    }
  }

  return result;
}

export function saldoInicialVigente(
  clienteId: string,
  saldosIniciales: SaldoInicial[],
  movimientos: Movimiento[],
  mesObjetivo: MonthKey,
): number {
  const candidatos = saldosIniciales
    .filter((si) => si.clienteId === clienteId && si.mes <= mesObjetivo)
    .toSorted((a, b) => a.mes.localeCompare(b.mes));

  const base = candidatos.at(-1);
  if (!base) return 0;

  const mesBase = base.mes;
  const movIntermedios = movimientos.filter((m) => {
    if (m.clienteId !== clienteId) return false;
    const mes = mesDe(m.fechaHora);
    return mes >= mesBase && mes < mesObjetivo;
  });

  return movIntermedios.reduce(
    (acc, m) => (m.anulado === true ? acc : acc + m.horas),
    base.horasIniciales,
  );
}
