import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";
import React from "react";
import { LoginScreen } from "@/ui/LoginScreen";

describe("LoginScreen", () => {
  it("renders an accessible 'Iniciar sesión con Google' button", () => {
    render(<LoginScreen onSignIn={() => {}} />);
    const btn = screen.getByRole("button", { name: /iniciar sesión con google/i });
    expect(btn).toBeInTheDocument();
  });

  it("calls onSignIn when the button is clicked", async () => {
    const onSignIn = vi.fn();
    const user = userEvent.setup();

    render(<LoginScreen onSignIn={onSignIn} />);
    await user.click(screen.getByRole("button", { name: /iniciar sesión con google/i }));

    expect(onSignIn).toHaveBeenCalledOnce();
  });

  it("does not call onSignIn on mount (only on click)", () => {
    const onSignIn = vi.fn();
    render(<LoginScreen onSignIn={onSignIn} />);
    expect(onSignIn).not.toHaveBeenCalled();
  });
});
