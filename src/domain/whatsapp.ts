export const MENSAJE_WHATSAPP_DEFECTO =
  "¡Hola! Ya salgo a recoger a los perros para su paseo 🐕";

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
 * el prefijo +) y arma la URL con el mensaje codificado. Marca `incompleto`
 * cuando el número no parece incluir el código de país +57 (Colombia).
 */
export function construirEnlaceWhatsApp(telefono: string, mensaje: string): EnlaceWhatsApp {
  const digitos = telefono.replace(/\D/g, "");
  const url = `https://wa.me/${digitos}?text=${encodeURIComponent(mensaje)}`;
  const incompleto = !esNumeroCompleto(digitos);
  return { url, incompleto };
}

function esNumeroCompleto(digitos: string): boolean {
  if (digitos.length !== LARGO_CON_PAIS) return false;
  return digitos.startsWith(CODIGO_PAIS_COLOMBIA);
}
