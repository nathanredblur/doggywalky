import { render, screen, act, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { LocalStore } from "@/store/localStore";
import { Outbox } from "@/store/outbox";
import { AppStateProvider } from "@/app/AppState";
import { PaseosScreen } from "@/ui/PaseosScreen";
import type { Sync } from "@/sync/sync";

// ── Fake sync ───────────────────────────────────────────────────────────────
function makeFakeSync(): Sync {
  return {
    async refresh() {},
    async pushPending() {},
    async ensurePeriodo() { return { folderId: "" }; },
    async rebuildForLogin() { return { folderId: "" }; },
    async rebuildFromSheet() {},
  };
}

// ── DB counter for isolation ─────────────────────────────────────────────────
let dbCounter = 0;
function freshNames() {
  dbCounter++;
  return { storeDb: `ps-store-${dbCounter}`, outboxDb: `ps-outbox-${dbCounter}` };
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

// Fixed clock: 2025-06-15 10:00 UTC
const BASE_TIME = new Date("2025-06-15T10:00:00.000Z");

function renderPaseos(
  store: LocalStore,
  outbox: Outbox,
  now: () => Date = () => BASE_TIME,
) {
  const sync = makeFakeSync();
  return render(
    <MemoryRouter>
      <AppStateProvider
        store={store}
        outbox={outbox}
        sync={sync}
        now={now}
        newId={newId}
        dispositivo="test"
      >
        <PaseosScreen now={now} />
      </AppStateProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  idCounter = 0;
  localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

// ── Tests ────────────────────────────────────────────────────────────────────

describe("PaseosScreen — dog list", () => {
  it("renders dogs grouped by their client", async () => {
    const { store, outbox } = await makeStore();

    // Seed: 1 client with 2 dogs
    await store.putCliente({ id: "c1", nombre: "Ana", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMascota({ id: "m1", clienteId: "c1", nombre: "Rex", activa: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMascota({ id: "m2", clienteId: "c1", nombre: "Luna", activa: true, creadoEn: BASE_TIME.toISOString() });

    renderPaseos(store, outbox);
    await waitFor(() => expect(screen.getByText("Ana")).toBeInTheDocument());

    expect(screen.getByText("Rex")).toBeInTheDocument();
    expect(screen.getByText("Luna")).toBeInTheDocument();
  });

  it("renders a dog's notas beneath its name when present", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMascota({ id: "m1", clienteId: "c1", nombre: "Rex", notas: "Muerde a extraños", activa: true, creadoEn: BASE_TIME.toISOString() });

    renderPaseos(store, outbox);
    await waitFor(() => expect(screen.getByText("Rex")).toBeInTheDocument());

    expect(screen.getByText("Muerde a extraños")).toBeInTheDocument();
  });

  it("shows a WhatsApp link with the client's number when a phone is set", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana", telefono: "+57 300 111 2233", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMascota({ id: "m1", clienteId: "c1", nombre: "Rex", activa: true, creadoEn: BASE_TIME.toISOString() });

    renderPaseos(store, outbox);
    await waitFor(() => expect(screen.getByText("Ana")).toBeInTheDocument());

    const link = screen.getByRole("link", { name: /whatsapp de ana/i });
    expect(link).toHaveAttribute("href", expect.stringContaining("wa.me/573001112233"));
  });

  it("shows a second WhatsApp link when the client has a second phone", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({
      id: "c1",
      nombre: "Ana",
      telefono: "+57 300 111 2233",
      telefono2: "+57 301 444 5566",
      activo: true,
      creadoEn: BASE_TIME.toISOString(),
    });
    await store.putMascota({ id: "m1", clienteId: "c1", nombre: "Rex", activa: true, creadoEn: BASE_TIME.toISOString() });

    renderPaseos(store, outbox);
    await waitFor(() => expect(screen.getByText("Ana")).toBeInTheDocument());

    expect(screen.getByRole("link", { name: /^whatsapp de ana/i })).toHaveAttribute(
      "href",
      expect.stringContaining("wa.me/573001112233"),
    );
    expect(screen.getByRole("link", { name: /whatsapp 2 de ana/i })).toHaveAttribute(
      "href",
      expect.stringContaining("wa.me/573014445566"),
    );
  });

  it("shows no WhatsApp link when the client has no phone", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMascota({ id: "m1", clienteId: "c1", nombre: "Rex", activa: true, creadoEn: BASE_TIME.toISOString() });

    renderPaseos(store, outbox);
    await waitFor(() => expect(screen.getByText("Ana")).toBeInTheDocument());

    expect(screen.queryByRole("link", { name: /whatsapp/i })).not.toBeInTheDocument();
  });

  it("shows an Iniciar button for each dog", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMascota({ id: "m1", clienteId: "c1", nombre: "Rex", activa: true, creadoEn: BASE_TIME.toISOString() });

    renderPaseos(store, outbox);
    await waitFor(() => expect(screen.getByText("Rex")).toBeInTheDocument());

    expect(screen.getByRole("button", { name: /iniciar.*Rex/i })).toBeInTheDocument();
  });

  it("hides dogs belonging to a deactivated client", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Activo", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putCliente({ id: "c2", nombre: "Inactivo", activo: false, creadoEn: BASE_TIME.toISOString() });
    await store.putMascota({ id: "m1", clienteId: "c1", nombre: "Rex", activa: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMascota({ id: "m2", clienteId: "c2", nombre: "Fido", activa: true, creadoEn: BASE_TIME.toISOString() });

    renderPaseos(store, outbox);
    await waitFor(() => expect(screen.getByText("Rex")).toBeInTheDocument());

    expect(screen.queryByText("Fido")).not.toBeInTheDocument();
  });
});

describe("PaseosScreen — iniciar paseo", () => {
  it("moves dog to En paseo ahora after clicking Iniciar", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMascota({ id: "m1", clienteId: "c1", nombre: "Rex", activa: true, creadoEn: BASE_TIME.toISOString() });

    const user = userEvent.setup();
    renderPaseos(store, outbox);

    await waitFor(() => expect(screen.getByRole("button", { name: /iniciar.*Rex/i })).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /iniciar.*Rex/i }));

    await waitFor(() =>
      expect(screen.getByText(/en paseo ahora/i)).toBeInTheDocument(),
    );
    expect(screen.getAllByText("Rex").length).toBeGreaterThanOrEqual(1);
  });

  it("disables Iniciar button for a dog already walking", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMascota({ id: "m1", clienteId: "c1", nombre: "Rex", activa: true, creadoEn: BASE_TIME.toISOString() });

    const user = userEvent.setup();
    renderPaseos(store, outbox);

    await waitFor(() => expect(screen.getByRole("button", { name: /iniciar.*Rex/i })).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /iniciar.*Rex/i }));

    // After starting, the Iniciar button for Rex should be disabled
    await waitFor(() => {
      const btn = screen.queryByRole("button", { name: /iniciar.*Rex/i });
      // Either the button is gone or it is disabled
      expect(btn === null || btn.hasAttribute("disabled")).toBe(true);
    });
  });
});

describe("PaseosScreen — terminar paseo", () => {
  it("shows Terminar button and live timer for active walk", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMascota({ id: "m1", clienteId: "c1", nombre: "Rex", activa: true, creadoEn: BASE_TIME.toISOString() });

    const user = userEvent.setup();
    renderPaseos(store, outbox);

    await waitFor(() => screen.getByRole("button", { name: /iniciar.*Rex/i }));
    await user.click(screen.getByRole("button", { name: /iniciar.*Rex/i }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /terminar/i })).toBeInTheDocument(),
    );
    // Timer shows human-readable elapsed; a just-started walk reads "0 min".
    expect(screen.getByText("0 min")).toBeInTheDocument();
  });

  it("opens modal and confirms terminar with edited hours + minutes", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMascota({ id: "m1", clienteId: "c1", nombre: "Rex", activa: true, creadoEn: BASE_TIME.toISOString() });

    // Advance clock 30 min so suggestedConsumo > 0
    let currentTime = BASE_TIME.getTime();
    const now = () => new Date(currentTime);
    const user = userEvent.setup();
    renderPaseos(store, outbox, now);

    await waitFor(() => screen.getByRole("button", { name: /iniciar.*Rex/i }));
    await user.click(screen.getByRole("button", { name: /iniciar.*Rex/i }));

    // Advance 30 minutes for the "now" clock used by the modal
    currentTime += 30 * 60 * 1000;

    await waitFor(() => screen.getByRole("button", { name: /terminar/i }));
    await user.click(screen.getByRole("button", { name: /terminar/i }));

    // Modal should appear
    await waitFor(() =>
      expect(screen.getByRole("dialog")).toBeInTheDocument(),
    );

    // Edit the consumed value: 1h 15min => 1.25
    const horasInput = screen.getByLabelText("Horas");
    const minutosInput = screen.getByLabelText("Minutos");
    await user.clear(horasInput);
    await user.type(horasInput, "1");
    await user.clear(minutosInput);
    await user.type(minutosInput, "15");

    // Confirm
    await user.click(screen.getByRole("button", { name: /confirmar/i }));

    // Walk should be gone from active
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /terminar/i })).not.toBeInTheDocument(),
    );

    // Verify the movimiento was persisted with horas = -1.25
    const movs = await store.getMovimientos();
    const paseo = movs.find((m) => m.tipo === "paseo" && m.fin !== undefined);
    expect(paseo?.horas).toBe(-1.25);
  });

  it("confirms terminar with 0 horas / 30 minutos as 0.5", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMascota({ id: "m1", clienteId: "c1", nombre: "Rex", activa: true, creadoEn: BASE_TIME.toISOString() });

    const user = userEvent.setup();
    renderPaseos(store, outbox);

    await waitFor(() => screen.getByRole("button", { name: /iniciar.*Rex/i }));
    await user.click(screen.getByRole("button", { name: /iniciar.*Rex/i }));

    await waitFor(() => screen.getByRole("button", { name: /terminar/i }));
    await user.click(screen.getByRole("button", { name: /terminar/i }));

    await waitFor(() => expect(screen.getByRole("dialog")).toBeInTheDocument());

    const horasInput = screen.getByLabelText("Horas");
    const minutosInput = screen.getByLabelText("Minutos");
    await user.clear(horasInput);
    await user.type(horasInput, "0");
    await user.clear(minutosInput);
    await user.type(minutosInput, "30");

    await user.click(screen.getByRole("button", { name: /confirmar/i }));

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /terminar/i })).not.toBeInTheDocument(),
    );

    const movs = await store.getMovimientos();
    const paseo = movs.find((m) => m.tipo === "paseo" && m.fin !== undefined);
    expect(paseo?.horas).toBe(-0.5);
  });

  it("clamps minutos above 59 down to 59 on confirm", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMascota({ id: "m1", clienteId: "c1", nombre: "Rex", activa: true, creadoEn: BASE_TIME.toISOString() });

    const user = userEvent.setup();
    renderPaseos(store, outbox);

    await waitFor(() => screen.getByRole("button", { name: /iniciar.*Rex/i }));
    await user.click(screen.getByRole("button", { name: /iniciar.*Rex/i }));

    await waitFor(() => screen.getByRole("button", { name: /terminar/i }));
    await user.click(screen.getByRole("button", { name: /terminar/i }));

    await waitFor(() => expect(screen.getByRole("dialog")).toBeInTheDocument());

    const horasInput = screen.getByLabelText("Horas");
    const minutosInput = screen.getByLabelText("Minutos");
    await user.clear(horasInput);
    await user.type(horasInput, "0");
    await user.clear(minutosInput);
    await user.type(minutosInput, "90");

    await user.click(screen.getByRole("button", { name: /confirmar/i }));

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /terminar/i })).not.toBeInTheDocument(),
    );

    // 59 minutos => 59/60 = 0.9833... => stored negative
    const movs = await store.getMovimientos();
    const paseo = movs.find((m) => m.tipo === "paseo" && m.fin !== undefined);
    expect(paseo?.horas).toBe(-(59 / 60));
  });

  it("can cancel the terminar modal without ending the walk", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMascota({ id: "m1", clienteId: "c1", nombre: "Rex", activa: true, creadoEn: BASE_TIME.toISOString() });

    const user = userEvent.setup();
    renderPaseos(store, outbox);

    await waitFor(() => screen.getByRole("button", { name: /iniciar.*Rex/i }));
    await user.click(screen.getByRole("button", { name: /iniciar.*Rex/i }));

    await waitFor(() => screen.getByRole("button", { name: /terminar/i }));
    await user.click(screen.getByRole("button", { name: /terminar/i }));

    await waitFor(() => screen.getByRole("dialog"));

    // Cancel
    await user.click(screen.getByRole("button", { name: /cancelar/i }));

    // Walk should still be active
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /terminar/i })).toBeInTheDocument(),
    );
  });
});

describe("PaseosScreen — timer display", () => {
  it("shows 0 min timer for a walk just started with frozen clock", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMascota({ id: "m1", clienteId: "c1", nombre: "Rex", activa: true, creadoEn: BASE_TIME.toISOString() });

    const user = userEvent.setup();
    const now = () => BASE_TIME; // frozen clock — elapsed stays 0
    renderPaseos(store, outbox, now);

    await waitFor(() => screen.getByRole("button", { name: /iniciar.*Rex/i }));
    await user.click(screen.getByRole("button", { name: /iniciar.*Rex/i }));

    await waitFor(() => expect(screen.getByText("0 min")).toBeInTheDocument());
  });
});

describe("PaseosScreen — empty state", () => {
  it("shows no active walks section when no walks running", async () => {
    const { store, outbox } = await makeStore();
    renderPaseos(store, outbox);

    await act(async () => {});
    expect(screen.queryByText(/en paseo ahora/i)).not.toBeInTheDocument();
  });

  it("shows no Iniciar buttons when there are no dogs", async () => {
    const { store, outbox } = await makeStore();
    renderPaseos(store, outbox);
    await act(async () => {});
    expect(screen.queryByRole("button", { name: /iniciar/i })).not.toBeInTheDocument();
  });

  it("shows a first-run empty state guiding to add a client", async () => {
    const { store, outbox } = await makeStore();
    renderPaseos(store, outbox);
    await act(async () => {});
    expect(screen.getByText(/aún no tienes clientes/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /agregar cliente/i })).toBeInTheDocument();
  });

  it("suppresses inactive dogs from the list", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMascota({ id: "m1", clienteId: "c1", nombre: "Inactive", activa: false, creadoEn: BASE_TIME.toISOString() });
    renderPaseos(store, outbox);

    // Wait for the list to settle (there are no active dogs, so client group won't appear)
    await act(async () => {});
    expect(screen.queryByText("Inactive")).not.toBeInTheDocument();
  });
});

describe("PaseosScreen — reload-mid-walk recovery", () => {
  it("shows dog as en paseo after a simulated reload with an active movimiento in store", async () => {
    // Seed a client, mascota, and an ACTIVE paseo movimiento (inicio, no fin)
    // directly into the store — simulating the persisted state after a mid-walk reload.
    const { store, outbox } = await makeStore();
    await store.putCliente({
      id: "c1",
      nombre: "Ana",
      activo: true,
      creadoEn: BASE_TIME.toISOString(),
    });
    await store.putMascota({
      id: "m1",
      clienteId: "c1",
      nombre: "Rex",
      activa: true,
      creadoEn: BASE_TIME.toISOString(),
    });

    // Persist an active paseo (inicio set, fin undefined) as AppState LOAD
    // will read getMovimientos() and filter by esPaseoActivo.
    await store.putMovimiento({
      id: "walk-1",
      fechaHora: BASE_TIME.toISOString(),
      tipo: "paseo",
      clienteId: "c1",
      mascotaId: "m1",
      inicio: BASE_TIME.toISOString(),
      horas: 0,
      dispositivo: "test",
    });

    // Mount a fresh AppStateProvider — no prior React state, only the seeded IDB.
    renderPaseos(store, outbox);

    // AppState loads from store on mount; the active walk should appear.
    await waitFor(() =>
      expect(screen.getByText(/en paseo ahora/i)).toBeInTheDocument(),
    );
    expect(screen.getAllByText("Rex").length).toBeGreaterThanOrEqual(1);
    // Terminar button proves the walk is shown as in-progress
    expect(screen.getByRole("button", { name: /terminar/i })).toBeInTheDocument();
  });
});

describe("PaseosScreen — tiempo al terminar", () => {
  it("prefills the real elapsed time uncapped when opening Terminar modal", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({
      id: "c1",
      nombre: "Ana",
      activo: true,
      creadoEn: BASE_TIME.toISOString(),
    });
    await store.putMascota({
      id: "m1",
      clienteId: "c1",
      nombre: "Rex",
      activa: true,
      creadoEn: BASE_TIME.toISOString(),
    });

    let currentTime = BASE_TIME.getTime();
    const now = () => new Date(currentTime);
    const user = userEvent.setup();
    renderPaseos(store, outbox, now);

    await waitFor(() => screen.getByRole("button", { name: /iniciar.*Rex/i }));
    await user.click(screen.getByRole("button", { name: /iniciar.*Rex/i }));

    // Advance 40 minutes — real consumption 40/60h, no longer capped to tope.
    currentTime += 40 * 60 * 1000;

    await waitFor(() => screen.getByRole("button", { name: /terminar/i }));
    await user.click(screen.getByRole("button", { name: /terminar/i }));

    await waitFor(() => expect(screen.getByRole("dialog")).toBeInTheDocument());

    // Real elapsed 40 min => Horas 0 / Minutos 40 (uncapped).
    expect(screen.getByLabelText("Horas")).toHaveValue(0);
    expect(screen.getByLabelText("Minutos")).toHaveValue(40);
  });

  it("quick buttons set 30 min and 1 h", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({
      id: "c1",
      nombre: "Ana",
      activo: true,
      creadoEn: BASE_TIME.toISOString(),
    });
    await store.putMascota({
      id: "m1",
      clienteId: "c1",
      nombre: "Rex",
      activa: true,
      creadoEn: BASE_TIME.toISOString(),
    });

    const user = userEvent.setup();
    renderPaseos(store, outbox);

    await waitFor(() => screen.getByRole("button", { name: /iniciar.*Rex/i }));
    await user.click(screen.getByRole("button", { name: /iniciar.*Rex/i }));

    await waitFor(() => screen.getByRole("button", { name: /terminar/i }));
    await user.click(screen.getByRole("button", { name: /terminar/i }));

    await waitFor(() => expect(screen.getByRole("dialog")).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "30 min" }));
    expect(screen.getByLabelText("Horas")).toHaveValue(0);
    expect(screen.getByLabelText("Minutos")).toHaveValue(30);

    await user.click(screen.getByRole("button", { name: "1 h" }));
    expect(screen.getByLabelText("Horas")).toHaveValue(1);
    expect(screen.getByLabelText("Minutos")).toHaveValue(0);
  });

  it("splits suggested consumo into whole hours + minutes on prefill", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({
      id: "c1",
      nombre: "Ana",
      activo: true,
      creadoEn: BASE_TIME.toISOString(),
    });
    await store.putMascota({
      id: "m1",
      clienteId: "c1",
      nombre: "Rex",
      activa: true,
      creadoEn: BASE_TIME.toISOString(),
    });

    let currentTime = BASE_TIME.getTime();
    const now = () => new Date(currentTime);
    const user = userEvent.setup();
    renderPaseos(store, outbox, now);

    await waitFor(() => screen.getByRole("button", { name: /iniciar.*Rex/i }));
    await user.click(screen.getByRole("button", { name: /iniciar.*Rex/i }));

    // Advance 1h 30min => suggested 1.5h => Horas 1 / Minutos 30
    currentTime += 90 * 60 * 1000;

    await waitFor(() => screen.getByRole("button", { name: /terminar/i }));
    await user.click(screen.getByRole("button", { name: /terminar/i }));

    await waitFor(() => expect(screen.getByRole("dialog")).toBeInTheDocument());

    expect(screen.getByLabelText("Horas")).toHaveValue(1);
    expect(screen.getByLabelText("Minutos")).toHaveValue(30);
  });
});
