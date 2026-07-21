import { useState, useEffect } from "react";
import { useAppState } from "@/app/AppState";
import { Button } from "@/ui/components/Button";

const SECTION_HEADER_CLASS = "text-xs font-semibold uppercase tracking-wide text-muted";
const FIELD_LABEL_CLASS = "text-sm font-medium text-body";
const FIELD_INPUT_CLASS =
  "w-full rounded-sm border border-hairline px-3 py-2.5 text-base text-ink " +
  "outline-none focus:border-ink";
const HELP_TEXT_CLASS = "text-[13px] text-muted";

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
    <main className="mx-auto max-w-[600px] p-4">
      <h1 className="mb-4 text-[22px] font-semibold tracking-tight text-ink">Ajustes</h1>

      <section aria-label="Configuración de paseo" className="border-t border-hairline pt-4">
        <h2 className={SECTION_HEADER_CLASS}>Paseo</h2>
        <div className="mt-3 flex flex-col gap-1.5">
          <label className={FIELD_LABEL_CLASS} htmlFor="tope-minutos">
            Tope de paseo (minutos)
          </label>
          <input
            id="tope-minutos"
            type="text"
            inputMode="numeric"
            className={FIELD_INPUT_CLASS}
            value={topeStr}
            onChange={handleTopeChange}
          />
        </div>
        <p className={`mt-2 ${HELP_TEXT_CLASS}`}>
          Máximo de minutos que se cobra por paseo (por defecto: 60).
        </p>
      </section>

      <section aria-label="Sincronización" className="mt-6 border-t border-hairline pt-4">
        <h2 className={SECTION_HEADER_CLASS}>Sincronización</h2>
        <div className="mt-3">
          <Button
            type="button"
            variant="secondary"
            onClick={() => void handleReconstruir()}
            disabled={rebuildStatus === "working"}
          >
            {rebuildStatus === "working"
              ? "Reconstruyendo…"
              : "Reconstruir caché desde el Sheet"}
          </Button>
        </div>
        {rebuildStatus === "done" && (
          <p role="status" className="mt-2 text-sm font-medium text-al-dia">
            Caché reconstruida desde el Sheet ✓
          </p>
        )}
        {rebuildStatus === "error" && (
          <p role="alert" className="mt-2 text-sm font-medium text-error">
            No se pudo reconstruir la caché: {rebuildError}
          </p>
        )}
        <p className={`mt-2 ${HELP_TEXT_CLASS}`}>
          Envía los cambios pendientes al Sheet y vuelve a leerlo como fuente
          autoritativa, reconstruyendo la caché local de movimientos.
        </p>
      </section>

      <section aria-label="Cuenta" className="mt-6 border-t border-hairline pt-4">
        <h2 className={SECTION_HEADER_CLASS}>Cuenta</h2>
        <div className="mt-3">
          <Button type="button" variant="secondary" onClick={onSignOut}>
            Cerrar sesión
          </Button>
        </div>
      </section>
    </main>
  );
}
