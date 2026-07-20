export type ISODateTime = string; // ISO 8601
export type MonthKey = string; // "YYYY-MM"

export interface Cliente {
  id: string;
  nombre: string;
  telefono?: string;
  notas?: string;
  activo: boolean;
  creadoEn: ISODateTime;
}

export interface Mascota {
  id: string;
  clienteId: string;
  nombre: string;
  notas?: string;
  activa: boolean;
  creadoEn: ISODateTime;
}

export type TipoMovimiento = "horas_agregadas" | "paseo" | "ajuste";

export interface Movimiento {
  id: string;
  fechaHora: ISODateTime;
  tipo: TipoMovimiento;
  clienteId: string;
  mascotaId?: string;
  inicio?: ISODateTime;
  fin?: ISODateTime;
  horas: number;
  detalle?: string;
  dispositivo?: string;
}

export interface SaldoInicial {
  mes: MonthKey;
  clienteId: string;
  horasIniciales: number;
}

export type EstadoCuenta = "al_dia" | "mora";

export interface SnapshotCliente {
  nombre: string;
  saldoHoras: number;
  estado: EstadoCuenta;
  movimientosRecientes: Movimiento[];
  actualizadoEn: ISODateTime;
}
