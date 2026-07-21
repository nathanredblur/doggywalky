import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, beforeEach } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { LocalStore } from "@/store/localStore";
import { Outbox } from "@/store/outbox";
import { AppStateProvider } from "@/app/AppState";
import { ClienteEditarScreen } from "@/ui/ClienteEditarScreen";
import type { Sync } from "@/sync/sync";

function makeFakeSync(): Sync {
  return {
    async refresh() {},
    async pushPending() {},
    async ensurePeriodo() {},
    async rebuildFromSheet() {},
  };
}

let dbCounter = 0;
function freshNames() {
  dbCounter++;
  return { storeDb: `ces-store-${dbCounter}`, outboxDb: `ces-outbox-${dbCounter}` };
}

let idCounter = 0;
function newId() {
  idCounter++;
  return `id-${idCounter}`;
}

beforeEach(() => {
  idCounter = 0;
});

async function makeStore() {
  const { storeDb, outboxDb } = freshNames();
  const store = new LocalStore(storeDb);
  await store.open();
  const outbox = new Outbox(outboxDb);
  await outbox.open();
  return { store, outbox };
}

const BASE_TIME = new Date("2025-06-15T10:00:00.000Z");

function renderEditar(store: LocalStore, outbox: Outbox, clienteId: string) {
  const sync = makeFakeSync();
  return render(
    <MemoryRouter initialEntries={[`/clientes/${clienteId}/editar`]}>
      <AppStateProvider
        store={store}
        outbox={outbox}
        sync={sync}
        now={() => BASE_TIME}
        newId={newId}
        dispositivo="test"
      >
        <Routes>
          <Route path="/clientes/:id/editar" element={<ClienteEditarScreen />} />
          <Route path="/clientes/:id" element={<div>Detalle del cliente</div>} />
        </Routes>
      </AppStateProvider>
    </MemoryRouter>,
  );
}

describe("ClienteEditarScreen — pre-fills form", () => {
  it("pre-fills the nombre field with the existing cliente nombre", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({
      id: "c1",
      nombre: "Ana García",
      activo: true,
      creadoEn: BASE_TIME.toISOString(),
    });

    renderEditar(store, outbox, "c1");

    await waitFor(() =>
      expect(screen.getByDisplayValue("Ana García")).toBeInTheDocument(),
    );
  });
});

describe("ClienteEditarScreen — save", () => {
  it("updates nombre, persists to store + outbox, and navigates to detail", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({
      id: "c1",
      nombre: "Ana García",
      activo: true,
      creadoEn: BASE_TIME.toISOString(),
    });

    const user = userEvent.setup();
    renderEditar(store, outbox, "c1");

    await waitFor(() =>
      expect(screen.getByDisplayValue("Ana García")).toBeInTheDocument(),
    );

    const input = screen.getByLabelText(/nombre/i);
    await user.clear(input);
    await waitFor(() => expect(input).toHaveValue(""));
    await user.type(input, "Ana Rodríguez");
    await user.click(screen.getByRole("button", { name: /guardar/i }));

    await waitFor(() =>
      expect(screen.getByText("Detalle del cliente")).toBeInTheDocument(),
    );

    const updated = await store.getCliente("c1");
    expect(updated?.nombre).toBe("Ana Rodríguez");

    const ops = await outbox.pending();
    expect(ops.some((o) => o.tipo === "actualizar_cliente")).toBe(true);
  });
});

describe("ClienteEditarScreen — cancel", () => {
  it("navigates to detail on cancel without modifying the client", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({
      id: "c1",
      nombre: "Ana García",
      activo: true,
      creadoEn: BASE_TIME.toISOString(),
    });

    const user = userEvent.setup();
    renderEditar(store, outbox, "c1");

    await waitFor(() =>
      expect(screen.getByDisplayValue("Ana García")).toBeInTheDocument(),
    );

    await user.click(screen.getByRole("button", { name: /cancelar/i }));

    await waitFor(() =>
      expect(screen.getByText("Detalle del cliente")).toBeInTheDocument(),
    );

    const unchanged = await store.getCliente("c1");
    expect(unchanged?.nombre).toBe("Ana García");
  });
});

describe("ClienteEditarScreen — teléfono placeholder", () => {
  it("muestra el placeholder con el formato esperado", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({
      id: "c1",
      nombre: "Ana García",
      activo: true,
      creadoEn: BASE_TIME.toISOString(),
    });

    renderEditar(store, outbox, "c1");

    await waitFor(() =>
      expect(screen.getByPlaceholderText("+57 300 123 4567")).toBeInTheDocument(),
    );
  });
});

describe("ClienteEditarScreen — unknown client", () => {
  it("shows not-found message for unknown id", async () => {
    const { store, outbox } = await makeStore();
    renderEditar(store, outbox, "nonexistent");
    await waitFor(() =>
      expect(screen.getByText(/cliente no encontrado/i)).toBeInTheDocument(),
    );
  });
});
