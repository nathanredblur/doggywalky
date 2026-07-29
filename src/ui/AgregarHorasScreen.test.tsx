import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { LocalStore } from "@/store/localStore";
import { Outbox } from "@/store/outbox";
import { AppStateProvider } from "@/app/AppState";
import { AgregarHorasScreen } from "@/ui/AgregarHorasScreen";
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
  return { storeDb: `ah-store-${dbCounter}`, outboxDb: `ah-outbox-${dbCounter}` };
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

function renderAgregarHoras(store: LocalStore, outbox: Outbox, clienteId: string) {
  const sync = makeFakeSync();
  return render(
    <MemoryRouter initialEntries={[`/clientes/${clienteId}/agregar-horas`]}>
      <AppStateProvider
        store={store}
        outbox={outbox}
        sync={sync}
        now={() => BASE_TIME}
        newId={newId}
        dispositivo="test"
      >
        <Routes>
          <Route path="/clientes/:id/agregar-horas" element={<AgregarHorasScreen />} />
          <Route path="/clientes/:id" element={<div>Detalle del cliente</div>} />
        </Routes>
      </AppStateProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  idCounter = 0;
});

describe("AgregarHorasScreen — form", () => {
  it("renders the heading and horas input", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });

    renderAgregarHoras(store, outbox, "c1");
    await waitFor(() => expect(screen.getByRole("heading", { name: /agregar horas/i })).toBeInTheDocument());
    expect(screen.getByLabelText(/horas/i)).toBeInTheDocument();
  });

  it("calls agregarHoras with parsed number and nota on submit", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });

    const user = userEvent.setup();
    renderAgregarHoras(store, outbox, "c1");

    await waitFor(() => expect(screen.getByLabelText(/^horas$/i)).toBeInTheDocument());
    await user.type(screen.getByLabelText(/^horas$/i), "3.5");
    await user.type(screen.getByLabelText(/nota/i), "Pago extra");
    await user.click(screen.getByRole("button", { name: /guardar/i }));

    // Verify persisted
    await waitFor(async () => {
      const movs = await store.getMovimientos();
      const mov = movs.find((m) => m.tipo === "horas_agregadas" && m.clienteId === "c1");
      expect(mov?.horas).toBe(3.5);
      expect(mov?.detalle).toBe("Pago extra");
    });
  });

  it("navigates back to detail on successful submit", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });

    const user = userEvent.setup();
    renderAgregarHoras(store, outbox, "c1");

    await waitFor(() => expect(screen.getByLabelText(/^horas$/i)).toBeInTheDocument());
    await user.type(screen.getByLabelText(/^horas$/i), "2");
    await user.click(screen.getByRole("button", { name: /guardar/i }));

    await waitFor(() => expect(screen.getByText("Detalle del cliente")).toBeInTheDocument());
  });

  it("shows error for non-positive horas", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });

    const user = userEvent.setup();
    renderAgregarHoras(store, outbox, "c1");

    await waitFor(() => expect(screen.getByLabelText(/^horas$/i)).toBeInTheDocument());
    await user.type(screen.getByLabelText(/^horas$/i), "-1");
    await user.click(screen.getByRole("button", { name: /guardar/i }));

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/positiv/i);
  });

  it("shows error for zero horas", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });

    const user = userEvent.setup();
    renderAgregarHoras(store, outbox, "c1");

    await waitFor(() => expect(screen.getByLabelText(/^horas$/i)).toBeInTheDocument());
    await user.type(screen.getByLabelText(/^horas$/i), "0");
    await user.click(screen.getByRole("button", { name: /guardar/i }));

    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("shows error for non-numeric input", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });

    const user = userEvent.setup();
    renderAgregarHoras(store, outbox, "c1");

    await waitFor(() => expect(screen.getByLabelText(/^horas$/i)).toBeInTheDocument());
    // type in a space to bypass required, then type non-numeric
    const input = screen.getByLabelText(/^horas$/i);
    // Manually set invalid via aria
    await user.type(input, "abc");
    await user.click(screen.getByRole("button", { name: /guardar/i }));

    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("shows unknown client message when id does not exist", async () => {
    const { store, outbox } = await makeStore();

    renderAgregarHoras(store, outbox, "nonexistent");
    await waitFor(() =>
      expect(screen.getByText(/cliente no encontrado/i)).toBeInTheDocument(),
    );
  });
});

describe("AgregarHorasScreen — agregarHoras action spy", () => {
  it("calls agregarHoras exactly once with correct args", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });

    // Spy by intercepting store.putMovimiento
    const putMovSpy = vi.spyOn(store, "putMovimiento");

    const user = userEvent.setup();
    renderAgregarHoras(store, outbox, "c1");

    await waitFor(() => expect(screen.getByLabelText(/^horas$/i)).toBeInTheDocument());
    await user.type(screen.getByLabelText(/^horas$/i), "4");
    await user.type(screen.getByLabelText(/nota/i), "Julio");
    await user.click(screen.getByRole("button", { name: /guardar/i }));

    await waitFor(() => expect(putMovSpy).toHaveBeenCalledOnce());
    const [saved] = putMovSpy.mock.calls[0]!;
    expect(saved.horas).toBe(4);
    expect(saved.detalle).toBe("Julio");
    expect(saved.clienteId).toBe("c1");
  });
});
