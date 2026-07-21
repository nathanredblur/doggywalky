// El usuario y sus clientes están en Colombia (WhatsApp usa +57), así que las
// fechas se formatean en español colombiano.
const LOCALE = "es-CO";

export function formatearFecha(iso: string): string {
  return new Date(iso).toLocaleDateString(LOCALE);
}

export function formatearFechaLarga(iso: string): string {
  return new Date(iso).toLocaleDateString(LOCALE, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
