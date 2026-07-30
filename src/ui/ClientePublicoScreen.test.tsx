import { render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ClientePublicoScreen } from "@/ui/ClientePublicoScreen";
import type { SnapshotCliente } from "@/domain/types";

const SAMPLE_SNAPSHOT: SnapshotCliente = {
  nombre: "Ana García",
  saldoHoras: 3.5,
  estado: "al_dia",
  movimientosRecientes: [
    {
      id: "m1",
      fechaHora: "2025-06-15T10:00:00.000Z",
      tipo: "horas_agregadas",
      clienteId: "c1",
      horas: 5,
      detalle: "Pago junio",
    },
    {
      id: "m2",
      fechaHora: "2025-06-10T08:00:00.000Z",
      tipo: "paseo",
      clienteId: "c1",
      horas: -1.5,
    },
  ],
  actualizadoEn: "2025-06-16T12:00:00.000Z",
};

function renderPublico(fileId: string) {
  return render(
    <MemoryRouter initialEntries={[`/cliente/${fileId}`]}>
      <Routes>
        <Route path="/cliente/:fileId" element={<ClientePublicoScreen />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("ClientePublicoScreen — success", () => {
  it("shows loading state initially", () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(SAMPLE_SNAPSHOT), { status: 200 }),
    );

    renderPublico("file-abc");
    expect(screen.getByText(/cargando/i)).toBeInTheDocument();
  });

  it("renders snapshot fields on success", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(SAMPLE_SNAPSHOT), { status: 200 }),
    );

    renderPublico("file-abc");

    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());

    expect(screen.getByText(/3\.5/)).toBeInTheDocument();
    expect(screen.getByText(/saldo a favor/i)).toBeInTheDocument();
  });

  it("shows movimientos recientes", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(SAMPLE_SNAPSHOT), { status: 200 }),
    );

    renderPublico("file-abc");
    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());

    // Should show the horas_agregadas movement
    expect(screen.getByText(/Pago junio/i)).toBeInTheDocument();
  });

  it("shows the dog name for a paseo with mascotaNombre", async () => {
    const conMascota: SnapshotCliente = {
      ...SAMPLE_SNAPSHOT,
      movimientosRecientes: [
        {
          id: "m3",
          fechaHora: "2025-06-12T09:00:00.000Z",
          tipo: "paseo",
          clienteId: "c1",
          mascotaId: "mas1",
          horas: -1,
          mascotaNombre: "Luna",
        },
      ],
    };
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(conMascota), { status: 200 }),
    );

    renderPublico("file-dog");
    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());
    expect(screen.getByText(/Paseo — Luna/)).toBeInTheDocument();
  });

  it("renders paseo without crashing when mascotaNombre is absent", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(SAMPLE_SNAPSHOT), { status: 200 }),
    );

    renderPublico("file-nodog");
    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());
    expect(screen.getByText("Paseo")).toBeInTheDocument();
  });

  it("shows 'actualizado el' with formatted date", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(SAMPLE_SNAPSHOT), { status: 200 }),
    );

    renderPublico("file-abc");
    await waitFor(() => expect(screen.getByText(/actualizado/i)).toBeInTheDocument());
  });

  it("shows mora indicator when estado is mora", async () => {
    const moraSnapshot: SnapshotCliente = { ...SAMPLE_SNAPSHOT, estado: "mora", saldoHoras: -2 };
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(moraSnapshot), { status: 200 }),
    );

    renderPublico("file-mora");
    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());
    expect(screen.getByText(/debe horas/i)).toBeInTheDocument();
  });

  it("fetches from the correct Drive media URL", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(SAMPLE_SNAPSHOT), { status: 200 }),
    );

    renderPublico("file-xyz-123");
    await waitFor(() => expect(screen.getByText("Ana García")).toBeInTheDocument());

    expect(fetchSpy).toHaveBeenCalledWith(
      "https://www.googleapis.com/drive/v3/files/file-xyz-123?alt=media&key=test-api-key",
    );
  });
});

describe("ClientePublicoScreen — missing API key", () => {
  it("shows a config error and does not fetch when the API key is absent", async () => {
    vi.stubEnv("VITE_GOOGLE_API_KEY", "");
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    renderPublico("file-abc");

    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(screen.getByRole("alert")).toHaveTextContent(/api key/i);
    expect(fetchSpy).not.toHaveBeenCalled();

    vi.unstubAllEnvs();
  });
});

describe("ClientePublicoScreen — errors", () => {
  it("shows clear error on 404", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("Not Found", { status: 404 }),
    );

    renderPublico("file-missing");
    await waitFor(() =>
      expect(screen.getByRole("alert")).toBeInTheDocument(),
    );
    expect(screen.getByRole("alert")).toHaveTextContent(/no encontrado/i);
  });

  it("shows clear error on generic fetch failure", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(
      new Error("Network error"),
    );

    renderPublico("file-error");
    await waitFor(() =>
      expect(screen.getByRole("alert")).toBeInTheDocument(),
    );
    expect(screen.getByRole("alert")).toHaveTextContent(/error/i);
  });

  it("shows error on non-ok response", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("Forbidden", { status: 403 }),
    );

    renderPublico("file-forbidden");
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
  });
});
