import { render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, beforeEach } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { LocalStore } from "@/store/localStore";
import { Outbox } from "@/store/outbox";
import { AppStateProvider } from "@/app/AppState";
import { BalanceScreen } from "@/ui/BalanceScreen";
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
  return { storeDb: `bs-store-${dbCounter}`, outboxDb: `bs-outbox-${dbCounter}` };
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

// Fixed month: 2025-06
const BASE_TIME = new Date("2025-06-15T10:00:00.000Z");

function renderBalance(store: LocalStore, outbox: Outbox) {
  const sync = makeFakeSync();
  return render(
    <MemoryRouter>
      <AppStateProvider
        store={store}
        outbox={outbox}
        sync={sync}
        now={() => BASE_TIME}
        newId={newId}
        dispositivo="test"
      >
        <BalanceScreen />
      </AppStateProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  idCounter = 0;
});

describe("BalanceScreen — totals", () => {
  it("shows heading Balance", async () => {
    const { store, outbox } = await makeStore();
    renderBalance(store, outbox);
    expect(screen.getByRole("heading", { name: /balance/i })).toBeInTheDocument();
  });

  it("shows zero totals when no movimientos", async () => {
    const { store, outbox } = await makeStore();
    renderBalance(store, outbox);
    await waitFor(() => {
      expect(screen.getByLabelText(/horas vendidas/i)).toHaveTextContent("0");
      expect(screen.getByLabelText(/horas consumidas/i)).toHaveTextContent("0");
    });
  });

  it("computes horas vendidas as sum of horas_agregadas", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMovimiento({ id: "m1", fechaHora: BASE_TIME.toISOString(), tipo: "horas_agregadas", clienteId: "c1", horas: 5 });
    await store.putMovimiento({ id: "m2", fechaHora: BASE_TIME.toISOString(), tipo: "horas_agregadas", clienteId: "c1", horas: 3 });

    renderBalance(store, outbox);
    await waitFor(() =>
      expect(screen.getByLabelText(/horas vendidas/i)).toHaveTextContent("8"),
    );
  });

  it("computes horas consumidas as sum of paseo magnitude", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana", activo: true, creadoEn: BASE_TIME.toISOString() });
    // Paseo horas are stored as negative
    await store.putMovimiento({ id: "m1", fechaHora: BASE_TIME.toISOString(), tipo: "paseo", clienteId: "c1", horas: -1 });
    await store.putMovimiento({ id: "m2", fechaHora: BASE_TIME.toISOString(), tipo: "paseo", clienteId: "c1", horas: -0.5 });

    renderBalance(store, outbox);
    await waitFor(() =>
      expect(screen.getByLabelText(/horas consumidas/i)).toHaveTextContent("1.5"),
    );
  });

  it("computes pendientes as vendidas minus consumidas", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMovimiento({ id: "m1", fechaHora: BASE_TIME.toISOString(), tipo: "horas_agregadas", clienteId: "c1", horas: 4 });
    await store.putMovimiento({ id: "m2", fechaHora: BASE_TIME.toISOString(), tipo: "paseo", clienteId: "c1", horas: -1 });

    renderBalance(store, outbox);
    await waitFor(() =>
      expect(screen.getByLabelText(/pendientes/i)).toHaveTextContent("3"),
    );
  });

  it("excludes anulado movimientos from the totals", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMovimiento({ id: "m1", fechaHora: BASE_TIME.toISOString(), tipo: "horas_agregadas", clienteId: "c1", horas: 5 });
    // Anulado — must NOT count toward vendidas
    await store.putMovimiento({ id: "m2", fechaHora: BASE_TIME.toISOString(), tipo: "horas_agregadas", clienteId: "c1", horas: 9, anulado: true });
    // Anulado paseo — must NOT count toward consumidas
    await store.putMovimiento({ id: "m3", fechaHora: BASE_TIME.toISOString(), tipo: "paseo", clienteId: "c1", horas: -4, anulado: true });

    renderBalance(store, outbox);
    await waitFor(() => {
      expect(screen.getByLabelText(/horas vendidas/i)).toHaveTextContent("5");
      expect(screen.getByLabelText(/horas consumidas/i)).toHaveTextContent("0");
    });
  });

  it("excludes movimientos from other months", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana", activo: true, creadoEn: BASE_TIME.toISOString() });
    // This month
    await store.putMovimiento({ id: "m1", fechaHora: "2025-06-10T08:00:00.000Z", tipo: "horas_agregadas", clienteId: "c1", horas: 5 });
    // Last month — should not count
    await store.putMovimiento({ id: "m2", fechaHora: "2025-05-10T08:00:00.000Z", tipo: "horas_agregadas", clienteId: "c1", horas: 10 });

    renderBalance(store, outbox);
    await waitFor(() =>
      expect(screen.getByLabelText(/horas vendidas/i)).toHaveTextContent("5"),
    );
  });
});

describe("BalanceScreen — mora list", () => {
  it("shows no mora section when all clients are al_dia", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMovimiento({ id: "m1", fechaHora: BASE_TIME.toISOString(), tipo: "horas_agregadas", clienteId: "c1", horas: 5 });

    renderBalance(store, outbox);
    await waitFor(() => expect(screen.getByLabelText(/horas vendidas/i)).toHaveTextContent("5"));

    expect(screen.queryByRole("list", { name: /en mora/i })).not.toBeInTheDocument();
  });

  it("shows only mora clients in the mora list", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana (al día)", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putCliente({ id: "c2", nombre: "Juan (mora)", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMovimiento({ id: "m1", fechaHora: BASE_TIME.toISOString(), tipo: "horas_agregadas", clienteId: "c1", horas: 5 });
    // c2 has negative saldo
    await store.putMovimiento({ id: "m2", fechaHora: BASE_TIME.toISOString(), tipo: "paseo", clienteId: "c2", horas: -2 });

    renderBalance(store, outbox);
    await waitFor(() => expect(screen.getByText(/Juan \(mora\)/)).toBeInTheDocument());

    expect(screen.queryByText(/Ana \(al día\)/)).not.toBeInTheDocument();
  });

  it("shows the hours-in-arrears magnitude for a mora client", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c2", nombre: "María López", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMovimiento({ id: "m1", fechaHora: BASE_TIME.toISOString(), tipo: "paseo", clienteId: "c2", horas: -2.5 });

    renderBalance(store, outbox);
    await waitFor(() =>
      expect(
        screen.getByText(
          (_content, el) =>
            el?.tagName === "LI" && el.textContent === "María López — 2.5 h en mora",
        ),
      ).toBeInTheDocument(),
    );
  });

  it("links each mora entry to the client's detail page", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c2", nombre: "María López", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMovimiento({ id: "m1", fechaHora: BASE_TIME.toISOString(), tipo: "paseo", clienteId: "c2", horas: -2.5 });

    renderBalance(store, outbox);
    const link = await screen.findByRole("link", { name: /María López/ });
    expect(link).toHaveAttribute("href", "/clientes/c2");
  });
});
