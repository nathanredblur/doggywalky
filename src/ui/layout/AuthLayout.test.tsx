import { render, screen } from "@testing-library/react";
import { describe, it, expect, afterEach } from "vitest";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import type { ReactNode } from "react";
import { AuthLayout } from "@/ui/layout/AuthLayout";

const realMatchMedia = window.matchMedia;

function preferReducedMotion() {
  window.matchMedia = (query: string): MediaQueryList =>
    ({
      matches: /prefers-reduced-motion/.test(query),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList;
}

afterEach(() => {
  window.matchMedia = realMatchMedia;
});

function renderLayout(child: ReactNode) {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route element={<AuthLayout />}>
          <Route index element={child} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("AuthLayout — landmark and content", () => {
  it("renders exactly one main landmark around the routed content", () => {
    renderLayout(<section aria-label="pantalla">Contenido</section>);

    expect(screen.getAllByRole("main")).toHaveLength(1);
  });

  it("renders the routed child content (motion wrapper keeps it queryable)", () => {
    renderLayout(<section aria-label="pantalla">Contenido de prueba</section>);

    expect(screen.getByText("Contenido de prueba")).toBeInTheDocument();
    // The screen must NOT introduce a second main landmark.
    expect(screen.queryByRole("main", { name: /pantalla/i })).not.toBeInTheDocument();
  });

  it("renders content and single main when reduced motion is preferred", () => {
    preferReducedMotion();
    renderLayout(<section aria-label="pantalla">Sin animación</section>);

    expect(screen.getByText("Sin animación")).toBeInTheDocument();
    expect(screen.getAllByRole("main")).toHaveLength(1);
  });
});
