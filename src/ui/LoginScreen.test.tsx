import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, it, expect, vi } from "vitest";
import { LoginScreen } from "@/ui/LoginScreen";

function renderLogin(props: Parameters<typeof LoginScreen>[0]) {
  return render(
    <MemoryRouter>
      <LoginScreen {...props} />
    </MemoryRouter>,
  );
}

describe("LoginScreen", () => {
  it("renders an accessible 'Iniciar sesión con Google' button", () => {
    renderLogin({ onSignIn: () => {} });
    const btn = screen.getByRole("button", { name: /iniciar sesión con google/i });
    expect(btn).toBeInTheDocument();
  });

  it("calls onSignIn when the button is clicked", async () => {
    const onSignIn = vi.fn();
    const user = userEvent.setup();

    renderLogin({ onSignIn });
    await user.click(screen.getByRole("button", { name: /iniciar sesión con google/i }));

    expect(onSignIn).toHaveBeenCalledOnce();
  });

  it("does not call onSignIn on mount (only on click)", () => {
    const onSignIn = vi.fn();
    renderLogin({ onSignIn });
    expect(onSignIn).not.toHaveBeenCalled();
  });

  it("disables the button and marks it busy while loading", () => {
    renderLogin({ onSignIn: () => {}, loading: true });
    const btn = screen.getByRole("button", { name: /iniciar sesión con google/i });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("aria-busy", "true");
  });

  it("links to the privacy policy", () => {
    renderLogin({ onSignIn: () => {} });
    expect(screen.getByRole("link", { name: /privacidad/i })).toHaveAttribute(
      "href",
      "/privacidad",
    );
  });

  it("opens the About dialog from the Acerca de button", async () => {
    const user = userEvent.setup();
    renderLogin({ onSignIn: () => {} });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /acerca de/i }));

    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /nathan redblur/i })).toHaveAttribute(
      "href",
      "https://nathanredblur.dev/projects/",
    );
  });

  it("links to the help page", () => {
    renderLogin({ onSignIn: () => {} });
    expect(screen.getByRole("link", { name: /ayuda/i })).toHaveAttribute("href", "/ayuda");
  });
});
