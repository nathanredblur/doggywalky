import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, it, expect } from "vitest";
import { AyudaScreen } from "@/ui/AyudaScreen";

function renderAyuda() {
  return render(
    <MemoryRouter>
      <AyudaScreen />
    </MemoryRouter>,
  );
}

describe("AyudaScreen", () => {
  it("renders a heading for each error code with a matching anchor id", () => {
    const { container } = renderAyuda();
    for (const code of ["permission", "network", "popup", "quota", "generic"]) {
      expect(container.querySelector(`#${code}`)).not.toBeNull();
    }
  });

  it("guides the reported permission case toward using another account", () => {
    renderAyuda();
    expect(
      screen.getByRole("heading", { name: /no tienes permiso para editar la hoja de cálculo/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/darte acceso de/i)).toBeInTheDocument();
    expect(screen.getAllByText(/usar otra cuenta/i).length).toBeGreaterThan(0);
  });

  it("links back to home and privacy", () => {
    renderAyuda();
    expect(screen.getByRole("link", { name: /volver al inicio/i })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: /privacidad/i })).toHaveAttribute(
      "href",
      "/privacidad",
    );
  });
});
