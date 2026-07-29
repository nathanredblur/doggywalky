import type { Cliente, Mascota, Movimiento, SaldoInicial, TipoMovimiento } from "@/domain/types";

// ── Helpers ───────────────────────────────────────────────────────────────────

function serializeBool(v: boolean): string {
  return v ? "TRUE" : "FALSE";
}

function parseBool(s: string): boolean | null {
  if (s === "TRUE") return true;
  if (s === "FALSE") return false;
  return null;
}

function parseNumber(s: string): number | null {
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function opt(s: string): string | undefined {
  return s !== "" ? s : undefined;
}

// ── Cliente ───────────────────────────────────────────────────────────────────
// Columns: id | nombre | telefono | notas | activo | creado_en | telefono2
// telefono2 is appended last so pre-existing 6-column rows still parse.

export function clienteAFila(c: Cliente): string[] {
  return [
    c.id,
    c.nombre,
    c.telefono ?? "",
    c.notas ?? "",
    serializeBool(c.activo),
    c.creadoEn,
    c.telefono2 ?? "",
  ];
}

export function filaACliente(row: string[]): Cliente | null {
  if (row.length < 6) return null;
  const [id, nombre, telefono, notas, activoStr, creadoEn] = row as [
    string,
    string,
    string,
    string,
    string,
    string,
  ];
  if (!id || !nombre) return null;
  const activo = parseBool(activoStr);
  if (activo === null) return null;

  const result: Cliente = { id, nombre, activo, creadoEn };
  const telefonoVal = opt(telefono);
  if (telefonoVal !== undefined) result.telefono = telefonoVal;
  const telefono2Val = opt(row[6] ?? "");
  if (telefono2Val !== undefined) result.telefono2 = telefono2Val;
  const notasVal = opt(notas);
  if (notasVal !== undefined) result.notas = notasVal;
  return result;
}

// ── Mascota ───────────────────────────────────────────────────────────────────
// Columns: id | cliente_id | nombre | notas | activa | creado_en

export function mascotaAFila(m: Mascota): string[] {
  return [
    m.id,
    m.clienteId,
    m.nombre,
    m.notas ?? "",
    serializeBool(m.activa),
    m.creadoEn,
  ];
}

export function filaAMascota(row: string[]): Mascota | null {
  if (row.length < 6) return null;
  const [id, clienteId, nombre, notas, activaStr, creadoEn] = row as [
    string,
    string,
    string,
    string,
    string,
    string,
  ];
  if (!id || !clienteId || !nombre) return null;
  const activa = parseBool(activaStr);
  if (activa === null) return null;

  const result: Mascota = { id, clienteId, nombre, activa, creadoEn };
  const notasVal = opt(notas);
  if (notasVal !== undefined) result.notas = notasVal;
  return result;
}

// ── SaldoInicial ──────────────────────────────────────────────────────────────
// Columns: mes | cliente_id | horas_iniciales

export function saldoInicialAFila(s: SaldoInicial): string[] {
  return [s.mes, s.clienteId, String(s.horasIniciales)];
}

export function filaASaldoInicial(row: string[]): SaldoInicial | null {
  if (row.length < 3) return null;
  const [mes, clienteId, horasStr] = row as [string, string, string];
  if (!mes || !clienteId) return null;
  const horasIniciales = parseNumber(horasStr);
  if (horasIniciales === null) return null;
  return { mes, clienteId, horasIniciales };
}

// ── Movimiento ────────────────────────────────────────────────────────────────
// Columns: id | fecha_hora | tipo | cliente_id | mascota_id | inicio | fin | horas | detalle | dispositivo | anulado

const TIPOS_VALIDOS = new Set<TipoMovimiento>(["horas_agregadas", "paseo", "ajuste"]);

function esTipoValido(s: string): s is TipoMovimiento {
  return TIPOS_VALIDOS.has(s as TipoMovimiento);
}

export function movimientoAFila(m: Movimiento): string[] {
  return [
    m.id,
    m.fechaHora,
    m.tipo,
    m.clienteId,
    m.mascotaId ?? "",
    m.inicio ?? "",
    m.fin ?? "",
    String(m.horas),
    m.detalle ?? "",
    m.dispositivo ?? "",
    serializeBool(m.anulado ?? false),
  ];
}

export function filaAMovimiento(row: string[]): Movimiento | null {
  if (row.length < 10) return null;
  const [id, fechaHora, tipoStr, clienteId, mascotaIdStr, inicioStr, finStr, horasStr, detalleStr, dispositivoStr] =
    row as [string, string, string, string, string, string, string, string, string, string];

  if (!id || !fechaHora || !clienteId) return null;
  if (!esTipoValido(tipoStr)) return null;

  const horas = parseNumber(horasStr);
  if (horas === null) return null;

  const result: Movimiento = { id, fechaHora, tipo: tipoStr, clienteId, horas };

  const mascotaIdVal = opt(mascotaIdStr);
  if (mascotaIdVal !== undefined) result.mascotaId = mascotaIdVal;
  const inicioVal = opt(inicioStr);
  if (inicioVal !== undefined) result.inicio = inicioVal;
  const finVal = opt(finStr);
  if (finVal !== undefined) result.fin = finVal;
  const detalleVal = opt(detalleStr);
  if (detalleVal !== undefined) result.detalle = detalleVal;
  const dispositivoVal = opt(dispositivoStr);
  if (dispositivoVal !== undefined) result.dispositivo = dispositivoVal;

  if (parseBool(row[10] ?? "") === true) result.anulado = true;

  return result;
}
