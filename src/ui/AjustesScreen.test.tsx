import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { MemoryRouter } from "react-router-dom";
import { AjustesScreen, TOPE_STORAGE_KEY } from "@/ui/AjustesScreen";

// AjustesScreen does NOT need AppState — it reads/writes localStorage directly
// and calls injected handlers.

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  localStorage.clear();
});

function renderAjustes(onSignOut?: () => void) {
  const signOut = onSignOut ?? (() => undefined);
  return render(
    <MemoryRouter>
      <AjustesScreen onSignOut={signOut} />
    </MemoryRouter>,
  );
}

describe("AjustesScreen — tope de paseo", () => {
  it("shows heading Ajustes", () => {
    renderAjustes();
    expect(screen.getByRole("heading", { name: /ajustes/i })).toBeInTheDocument();
  });

  it("shows default tope of 60 minutes when no value stored", () => {
    renderAjustes();
    expect(screen.getByLabelText(/tope de paseo/i)).toHaveValue("60");
  });

  it("loads persisted tope from localStorage on mount", () => {
    localStorage.setItem(TOPE_STORAGE_KEY, "45");
    renderAjustes();
    expect(screen.getByLabelText(/tope de paseo/i)).toHaveValue("45");
  });

  it("persists tope to localStorage when changed", async () => {
    const user = userEvent.setup();
    renderAjustes();

    const input = screen.getByLabelText(/tope de paseo/i);
    await user.clear(input);
    await user.type(input, "30");

    await waitFor(() =>
      expect(localStorage.getItem(TOPE_STORAGE_KEY)).toBe("30"),
    );
  });

  it("persisted tope survives remount", async () => {
    const user = userEvent.setup();
    const { unmount } = renderAjustes();

    const input = screen.getByLabelText(/tope de paseo/i);
    await user.clear(input);
    await user.type(input, "45");

    await waitFor(() => expect(localStorage.getItem(TOPE_STORAGE_KEY)).toBe("45"));
    unmount();

    // Remount — should read from localStorage
    renderAjustes();
    expect(screen.getByLabelText(/tope de paseo/i)).toHaveValue("45");
  });
});

describe("AjustesScreen — cerrar sesión", () => {
  it("calls onSignOut when Cerrar sesión button is clicked", async () => {
    const signOut = vi.fn();
    const user = userEvent.setup();
    renderAjustes(signOut);

    await user.click(screen.getByRole("button", { name: /cerrar sesión/i }));
    expect(signOut).toHaveBeenCalledOnce();
  });
});

describe("AjustesScreen — sync status", () => {
  it("renders a sync status section heading", () => {
    renderAjustes();
    // The h2 heading for the sync section
    expect(screen.getByRole("heading", { name: /sincronización/i })).toBeInTheDocument();
  });
});
