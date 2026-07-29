import type { MonthKey } from "@/domain/types";

export const SCOPES = "openid email profile https://www.googleapis.com/auth/drive.file";

export const APP_FOLDER_NAME = "DogWalks";

export function spreadsheetName(year: number): string {
  return `DogWalks_${year}`;
}

export const TABS = {
  clientes: "Clientes",
  mascotas: "Mascotas",
  saldosIniciales: "Saldos_Iniciales",
} as const;

export function movimientosTab(mes: MonthKey): string {
  return `Movimientos_${mes.replace("-", "_")}`;
}

export const HEADERS = {
  clientes: ["id", "nombre", "telefono", "notas", "activo", "creado_en", "telefono2"] as const,
  mascotas: ["id", "cliente_id", "nombre", "notas", "activa", "creado_en"] as const,
  saldosIniciales: ["mes", "cliente_id", "horas_iniciales"] as const,
  movimientos: [
    "id",
    "fecha_hora",
    "tipo",
    "cliente_id",
    "mascota_id",
    "inicio",
    "fin",
    "horas",
    "detalle",
    "dispositivo",
    "anulado",
  ] as const,
} as const;
