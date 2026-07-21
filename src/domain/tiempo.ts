const MINUTOS_POR_HORA = 60;

function normalizar(valor: number): number {
  if (Number.isNaN(valor) || valor < 0) return 0;
  return valor;
}

export function horasMinutosADecimal(horas: number, minutos: number): number {
  return normalizar(horas) + normalizar(minutos) / MINUTOS_POR_HORA;
}

const MS_POR_MINUTO = 60_000;

/**
 * Formatea una duración en milisegundos como texto legible: "2h 30 min",
 * "30 min" o "1h". Trunca a minutos completos; valores negativos o menores a
 * un minuto dan "0 min".
 */
export function formatearDuracion(ms: number): string {
  const totalMinutos = Math.max(0, Math.floor(ms / MS_POR_MINUTO));
  const horas = Math.floor(totalMinutos / MINUTOS_POR_HORA);
  const minutos = totalMinutos % MINUTOS_POR_HORA;
  if (horas === 0) return `${minutos} min`;
  if (minutos === 0) return `${horas}h`;
  return `${horas}h ${minutos} min`;
}

export function decimalAHorasMinutos(decimal: number): {
  horas: number;
  minutos: number;
} {
  const totalMinutos = Math.round(normalizar(decimal) * MINUTOS_POR_HORA);
  return {
    horas: Math.floor(totalMinutos / MINUTOS_POR_HORA),
    minutos: totalMinutos % MINUTOS_POR_HORA,
  };
}
