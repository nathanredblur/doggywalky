export const MENSAJE_WHATSAPP_DEFECTO =
  "¡Hola! Ya salgo a recoger a los perros para su paseo 🐕";

// Persisted locally (not in the Sheet): the message is device-level UX, not
// client data. Falls back to MENSAJE_WHATSAPP_DEFECTO when unset.
const LS_MENSAJE_KEY = "dogwalks:mensaje_whatsapp";

const CODIGO_PAIS_COLOMBIA = "57";
const LARGO_CON_PAIS = 12;

export interface EnlaceWhatsApp {
  url: string;
  incompleto: boolean;
}

/**
 * Construye un enlace wa.me a partir de un teléfono en texto libre.
 *
 * Normaliza el número a solo dígitos (quita espacios, guiones, paréntesis y
 * el prefijo +). Si `mensaje` está vacío, arma la URL sin texto predeterminado.
 * Marca `incompleto` cuando el número no parece incluir el código de país +57.
 */
export function construirEnlaceWhatsApp(telefono: string, mensaje?: string): EnlaceWhatsApp {
  const digitos = telefono.replace(/\D/g, "");
  const texto = mensaje?.trim();
  const url = texto
    ? `https://wa.me/${digitos}?text=${encodeURIComponent(texto)}`
    : `https://wa.me/${digitos}`;
  const incompleto = !esNumeroCompleto(digitos);
  return { url, incompleto };
}

/** Mensaje configurado por el usuario para los avisos de paseo, o el defecto. */
export function getMensajeWhatsApp(): string {
  return localStorage.getItem(LS_MENSAJE_KEY) ?? MENSAJE_WHATSAPP_DEFECTO;
}

/** Guarda el mensaje; vacío o igual al defecto vuelve al comportamiento por defecto. */
export function setMensajeWhatsApp(mensaje: string): void {
  const trimmed = mensaje.trim();
  if (trimmed && trimmed !== MENSAJE_WHATSAPP_DEFECTO) {
    localStorage.setItem(LS_MENSAJE_KEY, trimmed);
  } else {
    localStorage.removeItem(LS_MENSAJE_KEY);
  }
}

function esNumeroCompleto(digitos: string): boolean {
  if (digitos.length !== LARGO_CON_PAIS) return false;
  return digitos.startsWith(CODIGO_PAIS_COLOMBIA);
}
