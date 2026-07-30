import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { LocalStore } from "@/store/localStore";
import { Outbox } from "@/store/outbox";
import { AppStateProvider } from "@/app/AppState";
import { ClienteDetailScreen } from "@/ui/ClienteDetailScreen";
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
  return { storeDb: `cds-store-${dbCounter}`, outboxDb: `cds-outbox-${dbCounter}` };
}

let idCounter = 0;
function newId() {
  idCounter++;
  return `id-${idCounter}`;
}

function setClipboard(value: { writeText: (text: string) => Promise<void> } | undefined) {
  Object.defineProperty(navigator, "clipboard", {
    value,
    configurable: true,
    writable: true,
  });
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

function renderDetail(
  store: LocalStore,
  outbox: Outbox,
  clienteId: string,
  onShare?: (clienteId: string) => Promise<string>,
) {
  const sync = makeFakeSync();
  const shareFn = onShare ?? (() => Promise.resolve("https://example.com/link"));
  return render(
    <MemoryRouter initialEntries={[`/clientes/${clienteId}`]}>
      <AppStateProvider
        store={store}
        outbox={outbox}
        sync={sync}
        now={() => BASE_TIME}
        newId={newId}
        dispositivo="test"
      >
        <Routes>
          <Route
            path="/clientes/:id"
            element={<ClienteDetailScreen onShare={shareFn} />}
          />
          <Route path="/clientes" element={<div>Lista de clientes</div>} />
          <Route
            path="/clientes/:id/agregar-horas"
            element={<div>Agregar horas</div>}
          />
          <Route path="/clientes/:id/editar" element={<div>Editar cliente</div>} />
        </Routes>
      </AppStateProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  idCounter = 0;
});

describe("ClienteDetailScreen — info", () => {
  it("shows client name, saldo and estado", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMovimiento({
      id: "m1",
      fechaHora: BASE_TIME.toISOString(),
      tipo: "horas_agregadas",
      clienteId: "c1",
      horas: 5,
    });

    renderDetail(store, outbox, "c1");
    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());

    expect(screen.getByLabelText(/saldo de Ana García/i)).toHaveTextContent("5");
    expect(screen.getByLabelText(/estado de Ana García/i)).toHaveTextContent("Saldo a favor");
  });

  it("shows dogs for the client", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMascota({ id: "d1", clienteId: "c1", nombre: "Rex", activa: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMascota({ id: "d2", clienteId: "c1", nombre: "Luna", activa: true, creadoEn: BASE_TIME.toISOString() });

    renderDetail(store, outbox, "c1");
    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());

    expect(screen.getByText("Rex")).toBeInTheDocument();
    expect(screen.getByText("Luna")).toBeInTheDocument();
  });

  it("shows movimientos del mes for the client", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMovimiento({
      id: "m1",
      fechaHora: BASE_TIME.toISOString(),
      tipo: "horas_agregadas",
      clienteId: "c1",
      horas: 4,
      detalle: "Pago junio",
    });

    renderDetail(store, outbox, "c1");
    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());

    expect(screen.getByText(/Pago junio/)).toBeInTheDocument();
  });

  it("shows unknown client message when id does not exist", async () => {
    const { store, outbox } = await makeStore();

    renderDetail(store, outbox, "nonexistent");
    await waitFor(() =>
      expect(screen.getByText(/cliente no encontrado/i)).toBeInTheDocument(),
    );
  });
});

describe("ClienteDetailScreen — actions", () => {
  it("calls onShare when Compartir link is clicked", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });

    const shareFn = vi.fn().mockResolvedValue("https://example.com/c1");
    const user = userEvent.setup();
    renderDetail(store, outbox, "c1", shareFn);

    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /compartir/i }));

    expect(shareFn).toHaveBeenCalledOnce();
    expect(shareFn).toHaveBeenCalledWith("c1");
  });

  it("shows success feedback and copies the link when clipboard is available", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });

    const writeText = vi.fn().mockResolvedValue(undefined);
    const shareFn = vi.fn().mockResolvedValue("https://example.com/c1");
    const user = userEvent.setup();
    const original = navigator.clipboard;
    setClipboard({ writeText });
    renderDetail(store, outbox, "c1", shareFn);

    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /compartir/i }));

    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent("https://example.com/c1");
    expect(status).toHaveTextContent(/copiado/i);
    expect(writeText).toHaveBeenCalledWith("https://example.com/c1");

    setClipboard(original);
  });

  it("shows an alert with the error message when onShare rejects", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });

    const shareFn = vi.fn().mockRejectedValue(new Error("Sin conexión a Drive"));
    const user = userEvent.setup();
    renderDetail(store, outbox, "c1", shareFn);

    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /compartir/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/no se pudo compartir el link/i);
    expect(alert).toHaveTextContent(/Sin conexión a Drive/i);
  });

  it("still shows the link for manual copy when clipboard write rejects", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });

    const writeText = vi.fn().mockRejectedValue(new Error("denied"));
    const shareFn = vi.fn().mockResolvedValue("https://example.com/c1");
    const user = userEvent.setup();
    const original = navigator.clipboard;
    setClipboard({ writeText });
    renderDetail(store, outbox, "c1", shareFn);

    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /compartir/i }));

    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent("https://example.com/c1");
    expect(status).not.toHaveTextContent(/copiado/i);
    expect(screen.getByRole("button", { name: /copiar/i })).toBeInTheDocument();

    setClipboard(original);
  });

  it("still shows the link for manual copy when clipboard API is unavailable", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });

    const shareFn = vi.fn().mockResolvedValue("https://example.com/c1");
    const user = userEvent.setup();
    const original = navigator.clipboard;
    setClipboard(undefined);
    renderDetail(store, outbox, "c1", shareFn);

    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /compartir/i }));

    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent("https://example.com/c1");
    expect(screen.getByRole("button", { name: /copiar/i })).toBeInTheDocument();

    setClipboard(original);
  });

  it("Agregar horas button navigates to add-hours route", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });

    const user = userEvent.setup();
    renderDetail(store, outbox, "c1");

    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /agregar horas/i }));

    await waitFor(() => expect(screen.getByText("Agregar horas")).toBeInTheDocument());
  });

  it("el header expone un botón de editar que navega a la ruta de edición", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });

    const user = userEvent.setup();
    renderDetail(store, outbox, "c1");

    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /editar cliente/i }));

    await waitFor(() => expect(screen.getByText("Editar cliente")).toBeInTheDocument());
  });

  it("Acciones ya no tiene un botón 'Editar' de ancho completo", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });

    renderDetail(store, outbox, "c1");

    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: /^editar$/i })).not.toBeInTheDocument();
  });
});

describe("ClienteDetailScreen — editar/borrar movimientos", () => {
  it("hides anulado movimientos from the list", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMovimiento({
      id: "m1",
      fechaHora: BASE_TIME.toISOString(),
      tipo: "horas_agregadas",
      clienteId: "c1",
      horas: 4,
      detalle: "Activo visible",
    });
    await store.putMovimiento({
      id: "m2",
      fechaHora: BASE_TIME.toISOString(),
      tipo: "horas_agregadas",
      clienteId: "c1",
      horas: 9,
      detalle: "Ya borrado",
      anulado: true,
    });

    renderDetail(store, outbox, "c1");
    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());

    expect(screen.getByText(/Activo visible/)).toBeInTheDocument();
    expect(screen.queryByText(/Ya borrado/)).not.toBeInTheDocument();
  });

  it("edits a movimiento's horas via the inline form", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMovimiento({
      id: "m1",
      fechaHora: BASE_TIME.toISOString(),
      tipo: "horas_agregadas",
      clienteId: "c1",
      horas: 4,
      detalle: "Pago",
    });

    const user = userEvent.setup();
    renderDetail(store, outbox, "c1");
    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: /^editar movimiento$/i }));
    const horasInput = await screen.findByLabelText(/horas del movimiento/i);
    await user.clear(horasInput);
    await user.type(horasInput, "7");
    await user.click(screen.getByRole("button", { name: /guardar movimiento/i }));

    await waitFor(async () => {
      const stored = (await store.getMovimientos()).find((m) => m.id === "m1");
      expect(stored?.horas).toBe(7);
    });
  });

  it("stores negative horas when editing a paseo (walk is a deduction)", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMovimiento({
      id: "m1",
      fechaHora: BASE_TIME.toISOString(),
      tipo: "paseo",
      clienteId: "c1",
      horas: -2,
      detalle: "Paseo Rex",
      inicio: BASE_TIME.toISOString(),
      fin: new Date("2025-06-15T12:00:00.000Z").toISOString(),
    });

    const user = userEvent.setup();
    renderDetail(store, outbox, "c1");
    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: /^editar movimiento$/i }));
    const horasInput = await screen.findByLabelText(/horas del movimiento/i);
    await user.clear(horasInput);
    await user.type(horasInput, "1");
    await user.click(screen.getByRole("button", { name: /guardar movimiento/i }));

    await waitFor(async () => {
      const stored = (await store.getMovimientos()).find((m) => m.id === "m1");
      expect(stored?.horas).toBe(-1);
    });
  });

  it("stores positive horas when editing horas_agregadas even if a minus is typed", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMovimiento({
      id: "m1",
      fechaHora: BASE_TIME.toISOString(),
      tipo: "horas_agregadas",
      clienteId: "c1",
      horas: 4,
      detalle: "Pago",
    });

    const user = userEvent.setup();
    renderDetail(store, outbox, "c1");
    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: /^editar movimiento$/i }));
    const horasInput = await screen.findByLabelText(/horas del movimiento/i);
    await user.clear(horasInput);
    await user.type(horasInput, "-5");
    await user.click(screen.getByRole("button", { name: /guardar movimiento/i }));

    await waitFor(async () => {
      const stored = (await store.getMovimientos()).find((m) => m.id === "m1");
      expect(stored?.horas).toBe(5);
    });
  });

  it("lists movimientos most-recent-first by fechaHora", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMovimiento({
      id: "m1",
      fechaHora: "2025-06-10T10:00:00.000Z",
      tipo: "horas_agregadas",
      clienteId: "c1",
      horas: 4,
      detalle: "Mas antiguo",
    });
    await store.putMovimiento({
      id: "m2",
      fechaHora: "2025-06-20T10:00:00.000Z",
      tipo: "horas_agregadas",
      clienteId: "c1",
      horas: 4,
      detalle: "Mas reciente",
    });

    renderDetail(store, outbox, "c1");
    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());

    const items = screen.getAllByRole("listitem");
    const reciente = items.findIndex((li) => li.textContent?.includes("Mas reciente"));
    const antiguo = items.findIndex((li) => li.textContent?.includes("Mas antiguo"));
    expect(reciente).toBeGreaterThanOrEqual(0);
    expect(antiguo).toBeGreaterThanOrEqual(0);
    expect(reciente).toBeLessThan(antiguo);
  });

  it("hides active (in-progress) paseos and shows finished ones", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMovimiento({
      id: "m1",
      fechaHora: BASE_TIME.toISOString(),
      tipo: "paseo",
      clienteId: "c1",
      horas: 0,
      detalle: "Paseo en curso",
      inicio: BASE_TIME.toISOString(),
    });
    await store.putMovimiento({
      id: "m2",
      fechaHora: BASE_TIME.toISOString(),
      tipo: "paseo",
      clienteId: "c1",
      horas: -1,
      detalle: "Paseo terminado",
      inicio: BASE_TIME.toISOString(),
      fin: new Date("2025-06-15T11:00:00.000Z").toISOString(),
    });

    renderDetail(store, outbox, "c1");
    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());

    expect(screen.getByText(/Paseo terminado/)).toBeInTheDocument();
    expect(screen.queryByText(/Paseo en curso/)).not.toBeInTheDocument();
  });

  it("soft-deletes a movimiento when Borrar is confirmed", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMovimiento({
      id: "m1",
      fechaHora: BASE_TIME.toISOString(),
      tipo: "horas_agregadas",
      clienteId: "c1",
      horas: 4,
      detalle: "Pago",
    });

    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();
    renderDetail(store, outbox, "c1");
    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: /borrar movimiento/i }));

    await waitFor(async () => {
      const stored = (await store.getMovimientos()).find((m) => m.id === "m1");
      expect(stored?.anulado).toBe(true);
    });
    await waitFor(() => expect(screen.queryByText(/Pago/)).not.toBeInTheDocument());

    confirmSpy.mockRestore();
  });

  it("does not delete when Borrar is cancelled", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMovimiento({
      id: "m1",
      fechaHora: BASE_TIME.toISOString(),
      tipo: "horas_agregadas",
      clienteId: "c1",
      horas: 4,
      detalle: "Pago",
    });

    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    const user = userEvent.setup();
    renderDetail(store, outbox, "c1");
    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: /borrar movimiento/i }));

    const stored = (await store.getMovimientos()).find((m) => m.id === "m1");
    expect(stored?.anulado).toBeUndefined();

    confirmSpy.mockRestore();
  });
});

describe("ClienteDetailScreen — agregar perro", () => {
  it("adds a mascota from the detail view and shows it in the list", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });

    const user = userEvent.setup();
    renderDetail(store, outbox, "c1");

    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: /agregar perro/i }));

    const nameInput = await screen.findByLabelText(/nombre del perro/i);
    await user.type(nameInput, "Firulais");
    await user.click(screen.getByRole("button", { name: /guardar perro/i }));

    await waitFor(() => expect(screen.getByText("Firulais")).toBeInTheDocument());

    const mascotas = await store.getMascotas();
    expect(mascotas).toHaveLength(1);
    expect(mascotas[0]?.nombre).toBe("Firulais");
    expect(mascotas[0]?.clienteId).toBe("c1");

    const ops = await outbox.pending();
    expect(ops.some((o) => o.tipo === "crear_mascota")).toBe(true);
  });
});

describe("ClienteDetailScreen — editar perro", () => {
  it("edits a mascota's nombre and notas via the inline form", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMascota({ id: "d1", clienteId: "c1", nombre: "Rex", activa: true, creadoEn: BASE_TIME.toISOString() });

    const user = userEvent.setup();
    renderDetail(store, outbox, "c1");
    await waitFor(() => expect(screen.getByText("Rex")).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: /editar perro/i }));

    const nombreInput = await screen.findByLabelText(/nombre del perro/i);
    await user.clear(nombreInput);
    await user.type(nombreInput, "Rex II");
    const notasInput = screen.getByLabelText(/notas del perro/i);
    await user.type(notasInput, "Muerde a extraños");
    await user.click(screen.getByRole("button", { name: /guardar/i }));

    await waitFor(async () => {
      const stored = (await store.getMascotas()).find((m) => m.id === "d1");
      expect(stored?.nombre).toBe("Rex II");
      expect(stored?.notas).toBe("Muerde a extraños");
      expect(stored?.activa).toBe(true);
    });

    const ops = await outbox.pending();
    expect(ops.some((o) => o.tipo === "actualizar_mascota")).toBe(true);
  });

  it("archives a mascota by unchecking Activa and saving", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMascota({ id: "d1", clienteId: "c1", nombre: "Rex", activa: true, creadoEn: BASE_TIME.toISOString() });

    const user = userEvent.setup();
    renderDetail(store, outbox, "c1");
    await waitFor(() => expect(screen.getByText("Rex")).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: /editar perro/i }));
    await screen.findByLabelText(/nombre del perro/i);
    await user.click(screen.getByRole("checkbox", { name: /activa/i }));
    await user.click(screen.getByRole("button", { name: /guardar/i }));

    await waitFor(async () => {
      const stored = (await store.getMascotas()).find((m) => m.id === "d1");
      expect(stored?.activa).toBe(false);
    });
    await waitFor(() => expect(screen.getByText(/\(inactiva\)/)).toBeInTheDocument());
  });

  it("reactivates an archived mascota by checking Activa and saving", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({ id: "c1", nombre: "Ana García", activo: true, creadoEn: BASE_TIME.toISOString() });
    await store.putMascota({ id: "d1", clienteId: "c1", nombre: "Rex", activa: false, creadoEn: BASE_TIME.toISOString() });

    const user = userEvent.setup();
    renderDetail(store, outbox, "c1");
    await waitFor(() => expect(screen.getByText(/\(inactiva\)/)).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: /editar perro/i }));
    const activaCheckbox = await screen.findByRole("checkbox", { name: /activa/i });
    expect(activaCheckbox).not.toBeChecked();
    await user.click(activaCheckbox);
    await user.click(screen.getByRole("button", { name: /guardar/i }));

    await waitFor(async () => {
      const stored = (await store.getMascotas()).find((m) => m.id === "d1");
      expect(stored?.activa).toBe(true);
    });
    await waitFor(() => expect(screen.queryByText(/\(inactiva\)/)).not.toBeInTheDocument());
  });
});

describe("ClienteDetailScreen — WhatsApp", () => {
  it("muestra el botón de WhatsApp con el enlace correcto (número completo)", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({
      id: "c1",
      nombre: "Ana García",
      telefono: "+57 300 123 4567",
      activo: true,
      creadoEn: BASE_TIME.toISOString(),
    });

    renderDetail(store, outbox, "c1");

    const link = await screen.findByRole("link", { name: /whatsapp/i });
    // Detail links open the chat with no prefilled message (no ?text= param).
    expect(link).toHaveAttribute("href", "https://wa.me/573001234567");
    expect(link).toHaveAttribute("target", "_blank");
    expect(
      screen.queryByText(/código de país \+57/i),
    ).not.toBeInTheDocument();
  });

  it("muestra aviso cuando el número está incompleto (local)", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({
      id: "c1",
      nombre: "Ana García",
      telefono: "300 123 4567",
      activo: true,
      creadoEn: BASE_TIME.toISOString(),
    });

    renderDetail(store, outbox, "c1");

    await screen.findByRole("link", { name: /whatsapp/i });
    expect(screen.getByText(/código de país \+57/i)).toBeInTheDocument();
  });

  it("muestra sugerencia de agregar teléfono cuando no hay número", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({
      id: "c1",
      nombre: "Ana García",
      activo: true,
      creadoEn: BASE_TIME.toISOString(),
    });

    renderDetail(store, outbox, "c1");

    await screen.findByText("Ana García");
    expect(screen.getByText(/sin teléfono/i)).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /whatsapp/i }),
    ).not.toBeInTheDocument();
  });

  it("muestra dos botones de WhatsApp cuando hay un segundo teléfono", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({
      id: "c1",
      nombre: "Ana García",
      telefono: "+57 300 123 4567",
      telefono2: "+57 301 765 4321",
      activo: true,
      creadoEn: BASE_TIME.toISOString(),
    });

    renderDetail(store, outbox, "c1");

    const link1 = await screen.findByRole("link", { name: /^whatsapp$/i });
    const link2 = screen.getByRole("link", { name: /whatsapp 2/i });
    expect(link1).toHaveAttribute("href", "https://wa.me/573001234567");
    expect(link2).toHaveAttribute("href", "https://wa.me/573017654321");
  });
});

describe("ClienteDetailScreen — activar/desactivar", () => {
  it("desactiva al cliente y persiste el cambio", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({
      id: "c1",
      nombre: "Ana García",
      activo: true,
      creadoEn: BASE_TIME.toISOString(),
    });

    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();
    renderDetail(store, outbox, "c1");

    await user.click(await screen.findByRole("button", { name: /desactivar cliente/i }));

    await waitFor(() => expect(screen.getByText("Inactivo")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /activar cliente/i })).toBeInTheDocument();
    const guardado = await store.getCliente("c1");
    expect(guardado?.activo).toBe(false);

    confirmSpy.mockRestore();
  });

  it("Desactivar pide confirmación y solo desactiva al confirmar", async () => {
    const { store, outbox } = await makeStore();
    await store.putCliente({
      id: "c1",
      nombre: "Ana García",
      activo: true,
      creadoEn: BASE_TIME.toISOString(),
    });

    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    const user = userEvent.setup();
    renderDetail(store, outbox, "c1");

    await user.click(await screen.findByRole("button", { name: /desactivar cliente/i }));
    expect(confirmSpy).toHaveBeenCalled();
    expect((await store.getCliente("c1"))?.activo).toBe(true);

    confirmSpy.mockReturnValue(true);
    await user.click(screen.getByRole("button", { name: /desactivar cliente/i }));
    await waitFor(async () =>
      expect((await store.getCliente("c1"))?.activo).toBe(false),
    );

    confirmSpy.mockRestore();
  });
});
