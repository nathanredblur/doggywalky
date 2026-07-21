import { describe, expect, it } from "vitest";
import { MENSAJE_WHATSAPP_DEFECTO, construirEnlaceWhatsApp } from "@/domain/whatsapp";

describe("construirEnlaceWhatsApp", () => {
  it("número completo con +57 => URL correcta, no incompleto", () => {
    const { url, incompleto } = construirEnlaceWhatsApp("+57 300 123 4567", "Hola");
    expect(url).toBe("https://wa.me/573001234567?text=Hola");
    expect(incompleto).toBe(false);
  });

  it("número local de 10 dígitos => incompleto (sugiere +57)", () => {
    const { url, incompleto } = construirEnlaceWhatsApp("300 123 4567", "Hola");
    expect(url).toBe("https://wa.me/3001234567?text=Hola");
    expect(incompleto).toBe(true);
  });

  it("codifica el mensaje en la URL", () => {
    const { url } = construirEnlaceWhatsApp(
      "+573001234567",
      "¡Hola! Ya salgo a recoger a los perros 🐕",
    );
    expect(url).toContain("text=");
    const text = new URL(url).searchParams.get("text");
    expect(text).toBe("¡Hola! Ya salgo a recoger a los perros 🐕");
  });

  it("limpia espacios, guiones y paréntesis", () => {
    const { url } = construirEnlaceWhatsApp("(57) 300-123-4567", "Hola");
    expect(url).toBe("https://wa.me/573001234567?text=Hola");
  });

  it("teléfono vacío => sin dígitos, incompleto", () => {
    const { url, incompleto } = construirEnlaceWhatsApp("", "Hola");
    expect(url).toBe("https://wa.me/?text=Hola");
    expect(incompleto).toBe(true);
  });

  it("teléfono con solo basura => incompleto", () => {
    const { incompleto } = construirEnlaceWhatsApp("abc---", "Hola");
    expect(incompleto).toBe(true);
  });

  it("mensaje por defecto es una cadena no vacía", () => {
    expect(MENSAJE_WHATSAPP_DEFECTO.length).toBeGreaterThan(0);
  });
});
