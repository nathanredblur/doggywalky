import type { Movimiento } from "@/domain/types";

export function esPaseoActivo(m: Movimiento): boolean {
  if (m.anulado === true) return false;
  return m.tipo === "paseo" && !!m.inicio && !m.fin;
}

export function paseosActivos(movs: Movimiento[]): Movimiento[] {
  return movs.filter(esPaseoActivo);
}

export function tienePaseoActivo(
  movs: Movimiento[],
  mascotaId: string,
): boolean {
  return paseosActivos(movs).some((m) => m.mascotaId === mascotaId);
}
