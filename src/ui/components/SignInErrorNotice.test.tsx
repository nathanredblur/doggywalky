import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";
import { SignInErrorNotice } from "@/ui/components/SignInErrorNotice";
import type { SignInError } from "@/ui/components/SignInErrorNotice";

function renderNotice(
  error: SignInError,
  handlers: { onRetry?: () => void; onSwitchAccount?: () => void } = {},
) {
  return render(
    <MemoryRouter>
      <SignInErrorNotice
        error={error}
        onRetry={handlers.onRetry ?? (() => {})}
        onSwitchAccount={handlers.onSwitchAccount ?? (() => {})}
      />
    </MemoryRouter>,
  );
}

describe("SignInErrorNotice", () => {
  it("shows the out-of-space message with a link to Google Drive", () => {
    renderNotice({ code: "quota" });
    expect(screen.getByText(/no hay espacio en tu google drive/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /ir a google drive/i })).toHaveAttribute(
      "href",
      "https://drive.google.com/drive/quota",
    );
  });

  it("explains a permission error and offers switching account", () => {
    renderNotice({ code: "permission" });
    expect(screen.getByText(/permiso para editar/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /usar otra cuenta/i })).toBeInTheDocument();
  });

  it("shows a network-specific message", () => {
    renderNotice({ code: "network" });
    expect(screen.getByText(/sin conexión/i)).toBeInTheDocument();
  });

  it("shows a popup-blocked message", () => {
    renderNotice({ code: "popup" });
    expect(screen.getByText(/ventana de google/i)).toBeInTheDocument();
  });

  it("shows the generic technical detail and no Drive link", () => {
    renderNotice({ code: "generic", message: "HTTP 500 — boom" });
    expect(screen.getByText(/http 500 — boom/i)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /google drive/i })).not.toBeInTheDocument();
  });

  it("links to the matching help section", () => {
    renderNotice({ code: "permission" });
    expect(screen.getByRole("link", { name: /más ayuda/i })).toHaveAttribute(
      "href",
      "/ayuda#permission",
    );
  });

  it("calls onRetry when Reintentar is clicked", async () => {
    const onRetry = vi.fn();
    const user = userEvent.setup();
    renderNotice({ code: "quota" }, { onRetry });
    await user.click(screen.getByRole("button", { name: /reintentar/i }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("calls onSwitchAccount when Usar otra cuenta is clicked", async () => {
    const onSwitchAccount = vi.fn();
    const user = userEvent.setup();
    renderNotice({ code: "permission" }, { onSwitchAccount });
    await user.click(screen.getByRole("button", { name: /usar otra cuenta/i }));
    expect(onSwitchAccount).toHaveBeenCalledOnce();
  });
});
