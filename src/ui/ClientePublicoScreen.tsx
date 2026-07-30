import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { formatearFecha, formatearFechaLarga } from "@/domain/fecha";
import type { MovimientoReciente, SnapshotCliente } from "@/domain/types";

type State =
  | { status: "loading" }
  | { status: "ok"; snapshot: SnapshotCliente }
  | { status: "error"; message: string };

function driveMediaUrl(fileId: string, apiKey: string): string {
  return `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&key=${apiKey}`;
}

function movimientoDescripcion(mov: MovimientoReciente): string {
  if (mov.tipo === "horas_agregadas") return "Horas cargadas";
  if (mov.mascotaNombre) return `Paseo — ${mov.mascotaNombre}`;
  return "Paseo";
}

function MovimientosList({ movimientos }: { movimientos: MovimientoReciente[] }) {
  return (
    <ul className="flex flex-col divide-y divide-hairline-soft">
      {movimientos.map((mov) => {
        const suma = mov.horas > 0;
        return (
          <li key={mov.id} className="flex items-start justify-between gap-3 py-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm text-ink">{movimientoDescripcion(mov)}</span>
              {mov.detalle && <em className="text-[13px] not-italic text-muted">{mov.detalle}</em>}
              <small className="text-xs text-muted-soft">
                {formatearFecha(mov.fechaHora)}
              </small>
            </div>
            <span
              className={`shrink-0 text-sm font-semibold tabular-nums ${
                suma ? "text-al-dia" : "text-ink"
              }`}
            >
              {suma ? "+" : ""}
              {mov.horas.toFixed(1)} h
            </span>
          </li>
        );
      })}
    </ul>
  );
}

// Public route — does NOT require auth or AppState.
export function ClientePublicoScreen() {
  const { fileId } = useParams<{ fileId: string }>();
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    if (!fileId) {
      setState({ status: "error", message: "ID de archivo no especificado." });
      return;
    }

    // Public Drive downloads require an API key even for anyone-readable files.
    const apiKey = import.meta.env["VITE_GOOGLE_API_KEY"] as string | undefined;
    if (!apiKey) {
      setState({
        status: "error",
        message: "Falta configurar la API key de Google (VITE_GOOGLE_API_KEY).",
      });
      return;
    }

    const url = driveMediaUrl(fileId, apiKey);
    let cancelled = false;

    async function fetchSnapshot() {
      try {
        const res = await fetch(url);
        if (cancelled) return;

        if (res.status === 404) {
          setState({
            status: "error",
            message: "Archivo no encontrado. El enlace puede haber expirado o sido eliminado.",
          });
          return;
        }
        if (!res.ok) {
          setState({
            status: "error",
            message: `Error al cargar la información (código ${res.status}).`,
          });
          return;
        }

        const data: SnapshotCliente = (await res.json()) as SnapshotCliente;
        if (!cancelled) {
          setState({ status: "ok", snapshot: data });
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : "Error de red.";
          setState({ status: "error", message: `No se pudo cargar la información: ${msg}` });
        }
      }
    }

    void fetchSnapshot();
    return () => {
      cancelled = true;
    };
  }, [fileId]);

  if (state.status === "loading") {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-surface-soft px-4">
        <p className="text-sm text-muted">Cargando…</p>
      </main>
    );
  }

  if (state.status === "error") {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-surface-soft px-4">
        <p
          role="alert"
          className="max-w-sm rounded-md border border-primary-disabled bg-canvas px-5 py-4
            text-center text-sm text-error"
        >
          {state.message}
        </p>
      </main>
    );
  }

  const { snapshot } = state;
  const enMora = snapshot.estado === "mora";
  const fechaActualizado = formatearFechaLarga(snapshot.actualizadoEn);

  return (
    <main className="min-h-dvh bg-surface-soft px-4 py-8">
      <div className="mx-auto flex max-w-md flex-col gap-4">
        <div
          className="flex flex-col gap-4 rounded-md border border-hairline bg-canvas
            px-6 py-6"
        >
          <h1 className="text-[22px] font-semibold tracking-tight text-ink">{snapshot.nombre}</h1>

          <section aria-label="Estado de cuenta" className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-muted">Saldo</span>
              <span
                aria-label="saldo de horas"
                className={`text-2xl font-bold tabular-nums ${enMora ? "text-mora" : "text-ink"}`}
              >
                {snapshot.saldoHoras.toFixed(1)} h
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted">Estado</span>
              <span
                data-estado={snapshot.estado}
                className={`rounded-full px-3 py-1 text-[13px] font-semibold ${
                  enMora ? "bg-mora/10 text-mora" : "bg-al-dia/10 text-al-dia"
                }`}
              >
                {enMora ? "Debe horas" : "Saldo a favor"}
              </span>
            </div>
          </section>
        </div>

        {snapshot.movimientosRecientes.length > 0 && (
          <div
            className="flex flex-col gap-2 rounded-md border border-hairline bg-canvas
              px-6 py-5"
          >
            <h2 className="text-base font-semibold text-ink">Movimientos recientes</h2>
            <MovimientosList movimientos={snapshot.movimientosRecientes} />
          </div>
        )}

        <p className="px-1 text-xs text-muted-soft">Actualizado el {fechaActualizado}</p>
      </div>
    </main>
  );
}
