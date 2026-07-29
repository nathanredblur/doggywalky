import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, beforeEach } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { LocalStore } from "@/store/localStore";
import { Outbox } from "@/store/outbox";
import { AppStateProvider } from "@/app/AppState";
import { ClientesScreen } from "@/ui/ClientesScreen";
import type { Sync } from "@/sync/sync";

function makeFakeSync(): Sync {
  return {
    async refresh() {},
    async pushPending() {},
    async ensurePeriodo() { return { folderId: "" }; },
    async rebuildForLogin() { return { folderId: "" }; },
    async rebuildFromSheet() {},
  };
}

let dbCounter = 0;
function freshNames() {
  dbCounter++;
  return { storeDb: `cs-store-${dbCounter}`, outboxDb: `cs-outbox-${dbCounter}` };
}

let idCounter = 0;
function newId() {
  idCounter++;
  return `id-${idCounter}`;
}

async function makeStore() {
  const { storeDb, outboxDb } = freshNames();
  const store = new LocalStore(storeDb);
  await store.open();
  const outbox = new Outbox(outboxDb);
  await outbox.open();
  return { store, outbox };
}

const BASE_TIME = new Date("2025-06-15T10:00:00.000Z");

function renderClientes(store: LocalStore, outbox: Outbox) {
  const sync = makeFakeSync();
  return render(
    <MemoryRouter initialEntries={["/clientes"]}>
      <AppStateProvider
        store={store}
        outbox={outbox}
        sync={sync}
        now={() => BASE_TIME}
        newId={newId}
        dispositivo="test"
      >
        <Routes>
          <Route path="/clientes" element={<ClientesScreen />} />
          <Route path="/clientes/:id" element={<div>Detalle del cliente</div>} />
        </Routes>
      </AppStateProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  idCounter = 0;
});

describe("ClientesScreen — list", () => {
  it("renders the heading", async () => {
    const { store, outbox } = await makeStore();
    renderClientes(store, outbox);
    expect(screen.getByRole("heading", { name: /clientes/i })).toBeInTheDocument();
  });

  it("shows seeded clients with saldo and estado", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMovimiento({
      id: "m1",
      fechaHora: BASE_TIME.toISOString(),
      tipo: "horas_agregadas",
      clienteId: "c1",
      horas: 3,
    });

    renderClientes(store, outbox);
    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());

    // Saldo shown
    expect(screen.getByText(/3/)).toBeInTheDocument();
    // Estado: al_dia label (accessible)
    expect(screen.getByLabelText(/estado.*Ana García/i)).toBeInTheDocument();
  });

  it("shows mora indicator for client with negative balance", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Juan Mora", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMovimiento({
      id: "m1",
      fechaHora: BASE_TIME.toISOString(),
      tipo: "paseo",
      clienteId: "c1",
      horas: -2,
    });

    renderClientes(store, outbox);
    await waitFor(() => expect(screen.getByText("Juan Mora")).toBeInTheDocument());
    // The estado span (not the client name) should say "mora"
    expect(screen.getByLabelText(/estado de Juan Mora/i)).toHaveTextContent("mora");
  });

  it("navigates to /clientes/:id when client row is clicked", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });

    const user = userEvent.setup();
    renderClientes(store, outbox);
    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: /Ana García/i }));
    await waitFor(() => expect(screen.getByText("Detalle del cliente")).toBeInTheDocument());
  });
});

describe("ClientesScreen — crear cliente", () => {
  it("adding a client shows it in the list", async () => {
    const { store, outbox } = await makeStore();
    const user = userEvent.setup();
    renderClientes(store, outbox);

    // Open create form
    await user.click(screen.getByRole("button", { name: /agregar cliente/i }));

    // Fill nombre
    const input = await screen.findByLabelText(/nombre del cliente/i);
    await user.type(input, "Nuevo Cliente");
    await user.click(screen.getByRole("button", { name: /^guardar$/i }));

    await waitFor(() => expect(screen.getByText("Nuevo Cliente")).toBeInTheDocument());
  });

  it("cancelling create form hides it", async () => {
    const { store, outbox } = await makeStore();
    const user = userEvent.setup();
    renderClientes(store, outbox);

    await user.click(screen.getByRole("button", { name: /agregar cliente/i }));
    await screen.findByLabelText(/nombre del cliente/i);

    await user.click(screen.getByRole("button", { name: /cancelar/i }));
    expect(screen.queryByLabelText(/nombre del cliente/i)).not.toBeInTheDocument();
  });
});

describe("ClientesScreen — agregar mascota", () => {
  it("adding a dog for an existing client persists it", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });

    const user = userEvent.setup();
    renderClientes(store, outbox);
    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: /agregar mascota/i }));
    const clienteSelect = await screen.findByLabelText(/^cliente$/i);
    await user.selectOptions(clienteSelect, "c1");
    const nombreInput = screen.getByLabelText(/nombre de la mascota/i);
    await user.type(nombreInput, "Perro Nuevo");
    await user.click(screen.getByRole("button", { name: /^guardar mascota$/i }));

    const mascotas = await store.getMascotas();
    expect(mascotas.some((m) => m.nombre === "Perro Nuevo")).toBe(true);
  });
});

describe("ClientesScreen — clientes inactivos", () => {
  it("marks an inactive client with a tag and sorts it after active ones", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Zzz Inactivo", activo: false, creadoEn: BASE_TIME.toISOString() });
    await store.putCliente({ id: "c2", nombre: "Aaa Activo", activo: true, creadoEn: BASE_TIME.toISOString() });

    renderClientes(store, outbox);
    await waitFor(() => expect(screen.getByText("Aaa Activo")).toBeInTheDocument());

    // Active client renders before the inactive one regardless of name/order.
    const nombres = screen.getAllByRole("button", { name: /activo/i }).map((b) => b.textContent);
    expect(nombres[0]).toContain("Aaa Activo");
    expect(nombres[1]).toContain("Zzz Inactivo");
    expect(nombres[1]).toContain("Inactivo");
  });
});
