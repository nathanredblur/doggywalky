const MINUTOS_POR_HORA = 60;

function normalizar(valor: number): number {
  if (Number.isNaN(valor) || valor < 0) return 0;
  return valor;
}

export function horasMinutosADecimal(horas: number, minutos: number): number {
  return normalizar(horas) + normalizar(minutos) / MINUTOS_POR_HORA;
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
