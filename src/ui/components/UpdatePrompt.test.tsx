import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { UpdatePrompt } from "@/ui/components/UpdatePrompt";

const mocks = vi.hoisted(() => ({
  needRefresh: true,
  updateServiceWorker: vi.fn(),
  setNeedRefresh: vi.fn(),
}));

vi.mock("virtual:pwa-register/react", () => ({
  useRegisterSW: () => ({
    needRefresh: [mocks.needRefresh, mocks.setNeedRefresh],
    offlineReady: [false, vi.fn()],
    updateServiceWorker: mocks.updateServiceWorker,
  }),
}));

beforeEach(() => {
  mocks.needRefresh = true;
  mocks.updateServiceWorker.mockReset();
  mocks.setNeedRefresh.mockReset();
});

describe("UpdatePrompt", () => {
  it("renders nothing when no update is pending", () => {
    mocks.needRefresh = false;
    const { container } = render(<UpdatePrompt />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the banner when an update is pending", () => {
    render(<UpdatePrompt />);
    expect(screen.getByRole("alert")).toHaveTextContent(/versión nueva/i);
  });

  it("activates and reloads on Actualizar", async () => {
    const user = userEvent.setup();
    render(<UpdatePrompt />);
    await user.click(screen.getByRole("button", { name: /actualizar/i }));
    expect(mocks.updateServiceWorker).toHaveBeenCalledWith(true);
  });

  it("dismisses the banner on Descartar", async () => {
    const user = userEvent.setup();
    render(<UpdatePrompt />);
    await user.click(screen.getByRole("button", { name: /descartar/i }));
    expect(mocks.setNeedRefresh).toHaveBeenCalledWith(false);
  });
});
