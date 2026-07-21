import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { LocalStore } from "@/store/localStore";
import { Outbox } from "@/store/outbox";
import { AppStateProvider } from "@/app/AppState";
import { AjustesScreen, TOPE_STORAGE_KEY } from "@/ui/AjustesScreen";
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
    async ensurePeriodo() {},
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

describe("AjustesScreen — tope de paseo", () => {
  it("shows heading Ajustes", async () => {
    await renderAjustes();
    expect(screen.getByRole("heading", { name: /ajustes/i })).toBeInTheDocument();
  });

  it("shows default tope of 60 minutes when no value stored", async () => {
    await renderAjustes();
    expect(screen.getByLabelText(/tope de paseo/i)).toHaveValue("60");
  });

  it("loads persisted tope from localStorage on mount", async () => {
    localStorage.setItem(TOPE_STORAGE_KEY, "45");
    await renderAjustes();
    expect(screen.getByLabelText(/tope de paseo/i)).toHaveValue("45");
  });

  it("persists tope to localStorage when changed", async () => {
    const user = userEvent.setup();
    await renderAjustes();

    const input = screen.getByLabelText(/tope de paseo/i);
    await user.clear(input);
    await user.type(input, "30");

    await waitFor(() => expect(localStorage.getItem(TOPE_STORAGE_KEY)).toBe("30"));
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
