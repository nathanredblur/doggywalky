import { type FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { useAppState } from "@/app/AppState";
import { Button } from "@/ui/components/Button";
import { AboutDialog } from "@/ui/components/AboutDialog";
import {
  MENSAJE_WHATSAPP_DEFECTO,
  getMensajeWhatsApp,
  setMensajeWhatsApp,
} from "@/domain/whatsapp";

const SECTION_HEADER_CLASS = "text-xs font-semibold uppercase tracking-wide text-muted";
const HELP_TEXT_CLASS = "text-[13px] text-muted";
const FIELD_INPUT_CLASS =
  "w-full rounded-sm border border-hairline px-3 py-2.5 text-base text-ink " +
  "outline-none focus:border-ink";

type RebuildStatus = "idle" | "working" | "done" | "error";

const CONFIRM_MENSAJE =
  "Esto vuelve a leer el Google Sheet como fuente autoritativa. " +
  "Primero se envían los cambios pendientes, luego se borra toda la caché local " +
  "(clientes, mascotas, movimientos y saldos) y se reconstruye desde el Sheet. " +
  "¿Continuar?";

interface AjustesScreenProps {
  onSignOut: () => void;
}

export function AjustesScreen({ onSignOut }: AjustesScreenProps) {
  const { reconstruirCache, sincronizarAhora } = useAppState();
  const [rebuildStatus, setRebuildStatus] = useState<RebuildStatus>("idle");
  const [rebuildError, setRebuildError] = useState<string>("");
  const [syncStatus, setSyncStatus] = useState<RebuildStatus>("idle");
  const [syncError, setSyncError] = useState<string>("");
  const [showAbout, setShowAbout] = useState(false);
  const [mensaje, setMensaje] = useState(getMensajeWhatsApp);
  const [mensajeGuardado, setMensajeGuardado] = useState(false);

  function handleGuardarMensaje(e: FormEvent) {
    e.preventDefault();
    setMensajeWhatsApp(mensaje);
    setMensaje(getMensajeWhatsApp());
    setMensajeGuardado(true);
  }

  async function handleSincronizar() {
    setSyncStatus("working");
    setSyncError("");
    try {
      await sincronizarAhora();
      setSyncStatus("done");
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : String(err));
      setSyncStatus("error");
    }
  }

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

      <section aria-label="Mensaje de WhatsApp" className="border-t border-hairline pt-4">
        <h2 className={SECTION_HEADER_CLASS}>Mensaje de WhatsApp</h2>
        <form onSubmit={handleGuardarMensaje} className="mt-3 flex flex-col gap-2">
          <label className="sr-only" htmlFor="mensaje-whatsapp">
            Texto del mensaje de WhatsApp
          </label>
          <textarea
            id="mensaje-whatsapp"
            className={`${FIELD_INPUT_CLASS} min-h-20 resize-y`}
            value={mensaje}
            onChange={(e) => {
              setMensaje(e.target.value);
              setMensajeGuardado(false);
            }}
          />
          <div className="flex gap-3">
            <Button type="submit" variant="secondary">
              Guardar mensaje
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setMensaje(MENSAJE_WHATSAPP_DEFECTO);
                setMensajeGuardado(false);
              }}
            >
              Restaurar
            </Button>
          </div>
        </form>
        {mensajeGuardado && (
          <p role="status" className="mt-2 text-sm font-medium text-al-dia">
            Mensaje guardado ✓
          </p>
        )}
        <p className={`mt-2 ${HELP_TEXT_CLASS}`}>
          Texto que se precarga al abrir WhatsApp desde la vista Paseos. Se guarda solo en
          este dispositivo.
        </p>
      </section>

      <section aria-label="Sincronización" className="mt-6 border-t border-hairline pt-4">
        <h2 className={SECTION_HEADER_CLASS}>Sincronización</h2>
        <div className="mt-3">
          <Button
            type="button"
            variant="secondary"
            onClick={() => void handleSincronizar()}
            disabled={syncStatus === "working"}
          >
            {syncStatus === "working" ? "Sincronizando…" : "Sincronizar ahora"}
          </Button>
        </div>
        {syncStatus === "done" && (
          <p role="status" className="mt-2 text-sm font-medium text-al-dia">
            Sincronizado ✓
          </p>
        )}
        {syncStatus === "error" && (
          <p role="alert" className="mt-2 text-sm font-medium text-error">
            No se pudo sincronizar: {syncError}
          </p>
        )}
        <p className={`mt-2 ${HELP_TEXT_CLASS}`}>
          Envía los cambios pendientes al Sheet y descarga los últimos datos sin borrar la
          caché local.
        </p>
        <div className="mt-4">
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
          autoritativa, reconstruyendo toda la caché local desde cero.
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

      <section aria-label="Ayuda" className="mt-6 border-t border-hairline pt-4">
        <h2 className={SECTION_HEADER_CLASS}>Ayuda</h2>
        <div className="mt-3">
          <Link to="/ayuda" className="btn-secondary">
            Errores comunes y soluciones
          </Link>
        </div>
        <p className={`mt-2 ${HELP_TEXT_CLASS}`}>
          Guía de los errores más frecuentes al iniciar sesión y cómo resolverlos.
        </p>
      </section>

      <section aria-label="Acerca de" className="mt-6 border-t border-hairline pt-4">
        <h2 className={SECTION_HEADER_CLASS}>Acerca de</h2>
        <div className="mt-3">
          <Button type="button" variant="secondary" onClick={() => setShowAbout(true)}>
            Acerca de DogWalks
          </Button>
        </div>
        <p className={`mt-2 ${HELP_TEXT_CLASS}`}>Versión {__APP_VERSION__}</p>
      </section>

      <AboutDialog open={showAbout} onClose={() => setShowAbout(false)} />
    </div>
  );
}
