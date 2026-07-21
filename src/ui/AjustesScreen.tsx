import { useState, useEffect } from "react";
import { useAppState } from "@/app/AppState";

export const TOPE_STORAGE_KEY = "dogwalks:topeMinutos";
const DEFAULT_TOPE_MINUTOS = 60;

type RebuildStatus = "idle" | "working" | "done" | "error";

const CONFIRM_MENSAJE =
  "Esto vuelve a leer el Google Sheet como fuente autoritativa. " +
  "Primero se envían los cambios pendientes, luego se borra la caché local de " +
  "movimientos y se reconstruye desde el Sheet. ¿Continuar?";

interface AjustesScreenProps {
  onSignOut: () => void;
}

export function AjustesScreen({ onSignOut }: AjustesScreenProps) {
  const { reconstruirCache } = useAppState();
  const [rebuildStatus, setRebuildStatus] = useState<RebuildStatus>("idle");
  const [rebuildError, setRebuildError] = useState<string>("");

  async function handleReconstruir() {
    if (!window.confirm(CONFIRM_MENSAJE)) return;
    setRebuildStatus("working");
    setRebuildError("");
    try {
      await reconstruirCache();
      setRebuildStatus("done");
    } catch (err) {
      setRebuildError(err instanceof Error ? err.message : String(err));
      setRebuildStatus("error");
    }
  }

  const [topeStr, setTopeStr] = useState<string>(() => {
    const stored = localStorage.getItem(TOPE_STORAGE_KEY);
    if (stored !== null) {
      const parsed = parseInt(stored, 10);
      if (!isNaN(parsed) && parsed > 0) return stored;
    }
    return String(DEFAULT_TOPE_MINUTOS);
  });

  useEffect(() => {
    const val = parseInt(topeStr, 10);
    if (!isNaN(val) && val > 0) {
      localStorage.setItem(TOPE_STORAGE_KEY, String(val));
    }
  }, [topeStr]);

  function handleTopeChange(e: React.ChangeEvent<HTMLInputElement>) {
    setTopeStr(e.target.value);
  }

  return (
    <main>
      <h1>Ajustes</h1>

      <section aria-label="Configuración de paseo">
        <h2>Paseo</h2>
        <div>
          <label htmlFor="tope-minutos">Tope de paseo (minutos)</label>
          <input
            id="tope-minutos"
            type="text"
            inputMode="numeric"
            value={topeStr}
            onChange={handleTopeChange}
          />
        </div>
        <p style={{ fontSize: "0.85rem", color: "#666" }}>
          Máximo de minutos que se cobra por paseo (por defecto: 60).
        </p>
      </section>

      <section aria-label="Sincronización">
        <h2>Sincronización</h2>
        <button
          type="button"
          onClick={handleReconstruir}
          disabled={rebuildStatus === "working"}
        >
          {rebuildStatus === "working"
            ? "Reconstruyendo…"
            : "Reconstruir caché desde el Sheet"}
        </button>
        {rebuildStatus === "done" && (
          <p role="status" style={{ fontSize: "0.85rem", color: "#2e7d32" }}>
            Caché reconstruida desde el Sheet ✓
          </p>
        )}
        {rebuildStatus === "error" && (
          <p role="alert" style={{ fontSize: "0.85rem", color: "#c62828" }}>
            No se pudo reconstruir la caché: {rebuildError}
          </p>
        )}
        <p style={{ fontSize: "0.85rem", color: "#666" }}>
          Envía los cambios pendientes al Sheet y vuelve a leerlo como fuente
          autoritativa, reconstruyendo la caché local de movimientos.
        </p>
      </section>

      <section aria-label="Cuenta">
        <h2>Cuenta</h2>
        <button type="button" onClick={onSignOut}>
          Cerrar sesión
        </button>
      </section>
    </main>
  );
}
