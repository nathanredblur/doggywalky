import type {
  Cliente,
  EstadoCuenta,
  ISODateTime,
  Mascota,
  Movimiento,
  MovimientoReciente,
  SnapshotCliente,
} from "@/domain/types";

const MS_POR_HORA = 3_600_000;

/** Horas transcurridas entre inicio y fin (0 si fin <= inicio). Sin tope. */
export function consumoPaseo(inicio: ISODateTime, fin: ISODateTime): number {
  const ms = new Date(fin).getTime() - new Date(inicio).getTime();
  if (ms <= 0) return 0;
  return ms / MS_POR_HORA;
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
  mascotas: Mascota[],
): SnapshotCliente {
  const nombrePorMascota = new Map(mascotas.map((m) => [m.id, m.nombre]));
  const recientes: MovimientoReciente[] = movimientosRecientes
    .filter((m) => m.anulado !== true)
    .toSorted((a, b) => b.fechaHora.localeCompare(a.fechaHora))
    .slice(0, MAX_RECIENTES)
    .map((m) => {
      if (m.tipo !== "paseo" || m.mascotaId === undefined) return m;
      const mascotaNombre = nombrePorMascota.get(m.mascotaId);
      return mascotaNombre === undefined ? m : { ...m, mascotaNombre };
    });

  return {
    nombre: cliente.nombre,
    saldoHoras: saldo,
    estado: estadoCuenta(saldo),
    movimientosRecientes: recientes,
    actualizadoEn: ahora,
  };
}
