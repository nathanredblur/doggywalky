import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { SnapshotCliente } from "@/domain/types";

type State =
  | { status: "loading" }
  | { status: "ok"; snapshot: SnapshotCliente }
  | { status: "error"; message: string };

function driveMediaUrl(fileId: string): string {
  return `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`;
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

    let cancelled = false;

    async function fetchSnapshot() {
      try {
        const res = await fetch(driveMediaUrl(fileId!));
        if (cancelled) return;

        if (res.status === 404) {
          setState({ status: "error", message: "Archivo no encontrado. El enlace puede haber expirado o sido eliminado." });
          return;
        }
        if (!res.ok) {
          setState({ status: "error", message: `Error al cargar la información (código ${res.status}).` });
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
      <main>
        <p>Cargando…</p>
      </main>
    );
  }

  if (state.status === "error") {
    return (
      <main>
        <p role="alert" style={{ color: "#c00" }}>
          {state.message}
        </p>
      </main>
    );
  }

  const { snapshot } = state;
  const fechaActualizado = new Date(snapshot.actualizadoEn).toLocaleDateString("es-AR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <main>
      <h1>{snapshot.nombre}</h1>

      <section aria-label="Estado de cuenta">
        <p>
          <strong>Saldo:</strong>{" "}
          <span aria-label="saldo de horas">{snapshot.saldoHoras.toFixed(1)} h</span>
        </p>
        <p>
          <strong>Estado:</strong>{" "}
          <span style={{ color: snapshot.estado === "mora" ? "#c00" : "#080" }}>
            {snapshot.estado === "mora" ? "mora" : "al día"}
          </span>
        </p>
        <p style={{ fontSize: "0.8rem", color: "#666" }}>
          Actualizado el {fechaActualizado}
        </p>
      </section>

      {snapshot.movimientosRecientes.length > 0 && (
        <section aria-label="Movimientos recientes">
          <h2>Movimientos recientes</h2>
          <ul>
            {snapshot.movimientosRecientes.map((mov) => (
              <li key={mov.id}>
                <span>
                  {mov.horas > 0 ? "+" : ""}{mov.horas.toFixed(1)} h
                </span>
                {" — "}
                <span>
                  {mov.tipo === "horas_agregadas"
                    ? "Horas cargadas"
                    : mov.mascotaNombre
                      ? `Paseo — ${mov.mascotaNombre}`
                      : "Paseo"}
                </span>
                {mov.detalle && <> — <em>{mov.detalle}</em></>}
                {" "}
                <small style={{ color: "#666" }}>
                  {new Date(mov.fechaHora).toLocaleDateString("es-AR")}
                </small>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
