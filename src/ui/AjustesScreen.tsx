import { useState } from "react";
import { useAppState } from "@/app/AppState";
import { Button } from "@/ui/components/Button";

const SECTION_HEADER_CLASS = "text-xs font-semibold uppercase tracking-wide text-muted";
const HELP_TEXT_CLASS = "text-[13px] text-muted";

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

  return (
    <div className="mx-auto max-w-[600px] p-4">
      <h1 className="mb-4 text-[22px] font-semibold tracking-tight text-ink">Ajustes</h1>

      <section aria-label="Sincronización" className="border-t border-hairline pt-4">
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
    </div>
  );
}
