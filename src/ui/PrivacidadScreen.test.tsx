import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, it, expect } from "vitest";
import { PrivacidadScreen } from "@/ui/PrivacidadScreen";

function renderPrivacidad() {
  return render(
    <MemoryRouter>
      <PrivacidadScreen />
    </MemoryRouter>,
  );
}

describe("PrivacidadScreen", () => {
  it("renders the privacy policy heading", () => {
    renderPrivacidad();
    expect(
      screen.getByRole("heading", { level: 1, name: /política de privacidad/i }),
    ).toBeInTheDocument();
  });

  it("discloses the limited Drive scope used by the app", () => {
    renderPrivacidad();
    expect(screen.getByText(/drive\.file/)).toBeInTheDocument();
  });

  it("links back to the home screen", () => {
    renderPrivacidad();
    expect(screen.getByRole("link", { name: /volver al inicio/i })).toHaveAttribute("href", "/");
  });
});
