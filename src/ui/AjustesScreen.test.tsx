import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { LocalStore } from "@/store/localStore";
import { Outbox } from "@/store/outbox";
import { AppStateProvider } from "@/app/AppState";
import { AjustesScreen } from "@/ui/AjustesScreen";
import { MENSAJE_WHATSAPP_DEFECTO, getMensajeWhatsApp } from "@/domain/whatsapp";
import type { Sync } from "@/sync/sync";

let dbCounter = 0;
function freshNames() {
  dbCounter++;
  return { storeDb: `ajustes-store-${dbCounter}`, outboxDb: `ajustes-outbox-${dbCounter}` };
}

let idCounter = 0;
function newId() {
  idCounter++;
  return `id-${idCounter}`;
}

const BASE_TIME = new Date("2025-06-15T10:00:00.000Z");

async function makeStore() {
  const { storeDb, outboxDb } = freshNames();
  const store = new LocalStore(storeDb);
  await store.open();
  const outbox = new Outbox(outboxDb);
  await outbox.open();
  return { store, outbox };
}

function makeFakeSync(overrides?: Partial<Sync>): Sync {
  return {
    async refresh() {},
    async pushPending() {},
    async ensurePeriodo() { return { folderId: "" }; },
    async rebuildForLogin() { return { folderId: "" }; },
    async rebuildFromSheet() {},
    ...overrides,
  };
}

async function renderAjustes(opts?: { onSignOut?: () => void; sync?: Sync }) {
  const { store, outbox } = await makeStore();
  const signOut = opts?.onSignOut ?? (() => undefined);
  const sync = opts?.sync ?? makeFakeSync();
  const utils = render(
    <MemoryRouter>
      <AppStateProvider
        store={store}
        outbox={outbox}
        sync={sync}
        now={() => BASE_TIME}
        newId={newId}
        dispositivo="test"
      >
        <AjustesScreen onSignOut={signOut} />
      </AppStateProvider>
    </MemoryRouter>,
  );
  return { ...utils, sync };
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("AjustesScreen", () => {
  it("shows heading Ajustes", async () => {
    await renderAjustes();
    expect(screen.getByRole("heading", { name: /ajustes/i })).toBeInTheDocument();
  });
});

describe("AjustesScreen — mensaje de WhatsApp", () => {
  it("prefills the textarea with the default message", async () => {
    await renderAjustes();
    expect(screen.getByLabelText(/texto del mensaje/i)).toHaveValue(
      MENSAJE_WHATSAPP_DEFECTO,
    );
  });

  it("saves a custom message to local storage", async () => {
    const user = userEvent.setup();
    await renderAjustes();

    const textarea = screen.getByLabelText(/texto del mensaje/i);
    await user.clear(textarea);
    await user.type(textarea, "Voy en camino 🚗");
    await user.click(screen.getByRole("button", { name: /guardar mensaje/i }));

    expect(getMensajeWhatsApp()).toBe("Voy en camino 🚗");
    expect(screen.getByRole("status")).toHaveTextContent(/mensaje guardado/i);
  });

  it("restores the default message", async () => {
    const user = userEvent.setup();
    localStorage.setItem("dogwalks:mensaje_whatsapp", "Algo custom");
    await renderAjustes();

    await user.click(screen.getByRole("button", { name: /restaurar/i }));
    await user.click(screen.getByRole("button", { name: /guardar mensaje/i }));

    expect(getMensajeWhatsApp()).toBe(MENSAJE_WHATSAPP_DEFECTO);
  });
});

describe("AjustesScreen — acerca de", () => {
  it("opens the About dialog from the Acerca de button", async () => {
    const user = userEvent.setup();
    await renderAjustes();

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /acerca de dogwalks/i }));

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /nathan redblur/i })).toBeInTheDocument();
  });
});

describe("AjustesScreen — cerrar sesión", () => {
  it("calls onSignOut when Cerrar sesión button is clicked", async () => {
    const signOut = vi.fn();
    const user = userEvent.setup();
    await renderAjustes({ onSignOut: signOut });

    await user.click(screen.getByRole("button", { name: /cerrar sesión/i }));
    expect(signOut).toHaveBeenCalledOnce();
  });
});

describe("AjustesScreen — sincronizar ahora", () => {
  it("Sincronizar ahora llama sincronizarAhora y muestra confirmación", async () => {
    const pushPending = vi.fn().mockResolvedValue(undefined);
    const refresh = vi.fn().mockResolvedValue(undefined);
    const sync = makeFakeSync({ pushPending, refresh });
    const user = userEvent.setup();
    await renderAjustes({ sync });

    await user.click(screen.getByRole("button", { name: /sincronizar ahora/i }));

    await waitFor(() => expect(pushPending).toHaveBeenCalledOnce());
    expect(refresh).toHaveBeenCalled();
    expect(await screen.findByText(/sincronizado ✓/i)).toBeInTheDocument();
  });

  it("muestra un alert cuando la sincronización falla", async () => {
    const pushPending = vi.fn().mockRejectedValue(new Error("Sin conexión"));
    const sync = makeFakeSync({ pushPending });
    const user = userEvent.setup();
    await renderAjustes({ sync });

    await user.click(screen.getByRole("button", { name: /sincronizar ahora/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/sin conexión/i);
  });
});

describe("AjustesScreen — reconstruir caché", () => {
  it("renders the sync section heading and rebuild button", async () => {
    await renderAjustes();
    expect(
      screen.getByRole("heading", { name: /sincronización/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /reconstruir caché desde el sheet/i }),
    ).toBeInTheDocument();
  });

  it("rebuilds and shows success feedback when user confirms", async () => {
    const rebuild = vi.fn().mockResolvedValue(undefined);
    const sync = makeFakeSync({ rebuildFromSheet: rebuild });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();
    await renderAjustes({ sync });

    await user.click(
      screen.getByRole("button", { name: /reconstruir caché desde el sheet/i }),
    );

    await waitFor(() => expect(rebuild).toHaveBeenCalledOnce());
    expect(await screen.findByRole("status")).toHaveTextContent(/caché reconstruida/i);
  });

  it("does NOT rebuild when the user cancels the confirm", async () => {
    const rebuild = vi.fn().mockResolvedValue(undefined);
    const sync = makeFakeSync({ rebuildFromSheet: rebuild });
    vi.spyOn(window, "confirm").mockReturnValue(false);
    const user = userEvent.setup();
    await renderAjustes({ sync });

    await user.click(
      screen.getByRole("button", { name: /reconstruir caché desde el sheet/i }),
    );

    expect(rebuild).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows an alert with the error message when rebuild fails", async () => {
    const rebuild = vi.fn().mockRejectedValue(new Error("Sheet no disponible"));
    const sync = makeFakeSync({ rebuildFromSheet: rebuild });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();
    await renderAjustes({ sync });

    await user.click(
      screen.getByRole("button", { name: /reconstruir caché desde el sheet/i }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(/sheet no disponible/i);
  });
});
