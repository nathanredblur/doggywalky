import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useAppState } from "@/app/AppState";
import { consumoPaseo } from "@/domain/saldo";
import { esPaseoActivo } from "@/domain/paseos";
import { getMensajeWhatsApp, construirEnlaceWhatsApp } from "@/domain/whatsapp";
import { decimalAHorasMinutos, formatearDuracion, horasMinutosADecimal } from "@/domain/tiempo";
import { Button } from "@/ui/components/Button";
import { listItemVariants, reducedListItemVariants, listStagger, EASE_OUT } from "@/ui/motion";
import type { Mascota, Movimiento } from "@/domain/types";

// PaseosScreen derives active walks from `movimientosMes` (which is
// reactively updated by AppState on every iniciarPaseo / terminarPaseo),
// and maintains a tick-based elapsed counter for the live timers.

interface PaseosScreenProps {
  // `now` is injectable for tests; defaults to real clock.
  now?: () => Date;
}

interface TerminarModal {
  movId: string;
  inicio: string;
  mascotaNombre: string;
}

const CARD_CLASS =
  "flex items-center justify-between gap-3 rounded-md border border-hairline " +
  "bg-canvas px-4 py-3";
const INFO_STACK_CLASS = "flex min-w-0 flex-col gap-0.5";
const DOG_NAME_CLASS = "text-[15px] font-medium text-ink";

// Restringe los minutos al rango válido 0–59; NaN o negativos => 0.
function clampMinutos(minutos: number): number {
  if (Number.isNaN(minutos) || minutos < 0) return 0;
  return Math.min(minutos, 59);
}

interface ActiveWalksProps {
  movs: Movimiento[];
  mascotas: Mascota[];
  now: () => Date;
  reduce: boolean;
  onTerminar: (movId: string, inicio: string, nombre: string) => void;
}

function ActiveWalksSection({ movs, mascotas, now, reduce, onTerminar }: ActiveWalksProps) {
  const variants = reduce ? reducedListItemVariants : listItemVariants;
  return (
    <section className="mb-6" aria-label="Paseos activos">
      <h2 className="mb-3 text-base font-semibold tracking-tight text-ink">En paseo ahora</h2>
      <ul className="flex flex-col gap-2" role="list">
        {movs.map((mov, index) => {
          const mascota = mascotas.find((m) => m.id === mov.mascotaId);
          const nombre = mascota?.nombre ?? (mov.mascotaId ?? mov.id);
          const inicio = mov.inicio ?? mov.fechaHora;
          const elapsedMs = Math.max(0, now().getTime() - new Date(inicio).getTime());
          return (
            <motion.li
              key={mov.id}
              className={CARD_CLASS}
              variants={variants}
              initial="initial"
              animate="enter"
              {...(reduce ? {} : { transition: { delay: index * listStagger } })}
            >
              <div className={INFO_STACK_CLASS}>
                <span className={DOG_NAME_CLASS}>{nombre}</span>
                <time
                  className="text-[22px] font-bold tabular-nums tracking-wide text-primary"
                  dateTime={new Date(elapsedMs).toISOString()}
                >
                  {formatearDuracion(elapsedMs)}
                </time>
              </div>
              <Button
                type="button"
                className="min-h-11 whitespace-nowrap px-5"
                onClick={() => onTerminar(mov.id, inicio, nombre)}
              >
                Terminar
              </Button>
            </motion.li>
          );
        })}
      </ul>
    </section>
  );
}

interface DogListProps {
  clientes: { id: string; nombre: string; telefono?: string; telefono2?: string }[];
  mascotasByCliente: Map<string, Mascota[]>;
  walkingIds: Set<string | undefined>;
  onIniciar: (mascotaId: string) => void;
}

function DogListSection({ clientes, mascotasByCliente, walkingIds, onIniciar }: DogListProps) {
  const mensajeWhatsApp = getMensajeWhatsApp();
  return (
    <section aria-label="Mascotas">
      {clientes.map((cliente) => {
        const dogs = mascotasByCliente.get(cliente.id) ?? [];
        if (dogs.length === 0) return null;
        const enlacesWhatsApp = [cliente.telefono, cliente.telefono2]
          .map((t) => t?.trim())
          .filter((t): t is string => Boolean(t))
          .map((t, i) => ({
            url: construirEnlaceWhatsApp(t, mensajeWhatsApp).url,
            label: i === 0 ? "WhatsApp" : "WhatsApp 2",
            ariaLabel: i === 0 ? `WhatsApp de ${cliente.nombre}` : `WhatsApp 2 de ${cliente.nombre}`,
          }));
        return (
          <div key={cliente.id} className="mb-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3
                className="text-[13px] font-semibold uppercase tracking-wider text-muted"
              >
                {cliente.nombre}
              </h3>
              {enlacesWhatsApp.length > 0 && (
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  {enlacesWhatsApp.map((enlace) => (
                    <a
                      key={enlace.label}
                      href={enlace.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={enlace.ariaLabel}
                      className="inline-flex items-center rounded-full border border-hairline
                        px-3 py-1 text-[13px] font-medium text-ink no-underline transition-colors
                        hover:bg-surface-soft"
                    >
                      {enlace.label}
                    </a>
                  ))}
                </div>
              )}
            </div>
            <ul role="list" className="flex flex-col gap-2">
              {dogs.map((mascota) => (
                <li key={mascota.id} className={CARD_CLASS}>
                  <div className={INFO_STACK_CLASS}>
                    <span className={DOG_NAME_CLASS}>{mascota.nombre}</span>
                    {mascota.notas && (
                      <span className="text-[13px] text-muted">{mascota.notas}</span>
                    )}
                  </div>
                  <Button
                    type="button"
                    className="min-h-11 whitespace-nowrap px-5"
                    onClick={() => onIniciar(mascota.id)}
                    disabled={walkingIds.has(mascota.id)}
                    aria-label={`Iniciar ${mascota.nombre}`}
                  >
                    Iniciar
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

interface TerminarModalProps {
  modal: TerminarModal;
  horas: string;
  minutos: string;
  reduce: boolean;
  onHoras: (v: string) => void;
  onMinutos: (v: string) => void;
  onQuickSet: (horas: number, minutos: number) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

const INPUT_CLASS =
  "w-full rounded-sm border border-hairline px-3.5 py-2.5 text-base " +
  "tabular-nums text-ink outline-none focus:border-ink";

function TerminarModalView({
  modal,
  horas,
  minutos,
  reduce,
  onHoras,
  onMinutos,
  onQuickSet,
  onCancel,
  onConfirm,
}: TerminarModalProps) {
  const scrim = reduce
    ? {}
    : { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } };
  const sheet = reduce
    ? {}
    : {
        initial: { y: "100%" },
        animate: { y: 0 },
        exit: { y: "100%" },
        transition: { duration: 0.22, ease: EASE_OUT },
      };
  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={`Terminar paseo de ${modal.mascotaNombre}`}
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50"
      {...scrim}
    >
      <motion.div
        className="flex w-full max-w-md flex-col gap-3 rounded-t-[16px] bg-canvas px-6 pb-8 pt-6"
        {...sheet}
      >
        <h2 className="text-lg font-bold tracking-tight text-ink">
          Terminar paseo de {modal.mascotaNombre}
        </h2>
        <div className="flex gap-3">
          <div className="flex flex-1 flex-col gap-1.5">
            <label className="text-sm font-medium text-body" htmlFor="consumo-horas">
              Horas
            </label>
            <input
              id="consumo-horas"
              type="number"
              inputMode="numeric"
              min="0"
              step="1"
              value={horas}
              onChange={(e) => onHoras(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div className="flex flex-1 flex-col gap-1.5">
            <label className="text-sm font-medium text-body" htmlFor="consumo-minutos">
              Minutos
            </label>
            <input
              id="consumo-minutos"
              type="number"
              inputMode="numeric"
              min="0"
              max="59"
              step="1"
              value={minutos}
              onChange={(e) => onMinutos(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted">Rápido:</span>
          <button
            type="button"
            onClick={() => onQuickSet(0, 30)}
            className="rounded-full border border-hairline px-4 py-1.5 text-sm font-medium
              text-ink transition-colors hover:bg-surface-soft"
          >
            30 min
          </button>
          <button
            type="button"
            onClick={() => onQuickSet(1, 0)}
            className="rounded-full border border-hairline px-4 py-1.5 text-sm font-medium
              text-ink transition-colors hover:bg-surface-soft"
          >
            1 h
          </button>
        </div>
        <div className="mt-2 flex gap-3">
          <Button type="button" variant="secondary" className="flex-1" onClick={onCancel}>
            Cancelar
          </Button>
          <Button type="button" className="flex-1" onClick={onConfirm}>
            Confirmar
          </Button>
        </div>
      </motion.div>
    </motion.div>
  );
}

export function PaseosScreen({ now = () => new Date() }: PaseosScreenProps) {
  const { clientes, mascotas, movimientosMes, iniciarPaseo, terminarPaseo } = useAppState();
  const navigate = useNavigate();
  const reduce = useReducedMotion() ?? false;
  const [, forceUpdate] = useState(0);
  const nowRef = useRef(now);
  nowRef.current = now;

  // Tick every second to refresh elapsed timers
  useEffect(() => {
    const id = setInterval(() => forceUpdate((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const [modal, setModal] = useState<TerminarModal | null>(null);
  const [editedHoras, setEditedHoras] = useState<string>("");
  const [editedMinutos, setEditedMinutos] = useState<string>("");
  const [startError, setStartError] = useState<string | null>(null);

  // Derive active walks directly from movimientosMes (reactively updated)
  const activeMovs = movimientosMes.filter(esPaseoActivo);
  const activeWalkMascotaIds = new Set(activeMovs.map((m) => m.mascotaId));

  async function handleIniciar(mascotaId: string) {
    setStartError(null);
    try {
      await iniciarPaseo(mascotaId);
    } catch (err) {
      setStartError(err instanceof Error ? err.message : "Error al iniciar paseo");
    }
  }

  function handleOpenTerminar(movId: string, inicio: string, mascotaNombre: string) {
    const nowDate = nowRef.current();
    // Suggest the real elapsed time so the walker sees what was actually
    // consumed and can adjust down with the quick buttons if needed.
    const realHoras = consumoPaseo(inicio, nowDate.toISOString());
    const { horas, minutos } = decimalAHorasMinutos(realHoras);
    setEditedHoras(String(horas));
    setEditedMinutos(String(minutos));
    setModal({ movId, inicio, mascotaNombre });
  }

  function handleQuickSet(horas: number, minutos: number) {
    setEditedHoras(String(horas));
    setEditedMinutos(String(minutos));
  }

  async function handleConfirmTerminar() {
    if (!modal) return;
    const horasValue = parseFloat(editedHoras);
    const minutosValue = clampMinutos(parseFloat(editedMinutos));
    const consumed = horasMinutosADecimal(horasValue, minutosValue);
    await terminarPaseo(modal.movId, consumed);
    setModal(null);
  }

  // Group active mascotas by cliente. Dogs of deactivated clients are hidden.
  const clienteActivoIds = new Set(clientes.filter((c) => c.activo).map((c) => c.id));
  const activeMascotas = mascotas.filter(
    (m) => m.activa && clienteActivoIds.has(m.clienteId),
  );
  const mascotasByCliente = new Map<string, Mascota[]>();
  for (const m of activeMascotas) {
    const arr = mascotasByCliente.get(m.clienteId) ?? [];
    arr.push(m);
    mascotasByCliente.set(m.clienteId, arr);
  }

  return (
    <div className="mx-auto max-w-[600px] p-4">
      {activeMovs.length > 0 && (
        <ActiveWalksSection
          movs={activeMovs}
          mascotas={mascotas}
          now={nowRef.current}
          reduce={reduce}
          onTerminar={handleOpenTerminar}
        />
      )}

      {startError && (
        <p
          role="alert"
          className="my-2 rounded-sm border border-primary-disabled bg-primary-disabled/20
            px-3.5 py-2.5 text-sm text-error"
        >
          {startError}
        </p>
      )}

      {clientes.length > 0 && (
        <DogListSection
          clientes={clientes}
          mascotasByCliente={mascotasByCliente}
          walkingIds={activeWalkMascotaIds}
          onIniciar={(id) => void handleIniciar(id)}
        />
      )}

      {activeMovs.length === 0 && mascotasByCliente.size === 0 && (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <p className="text-base font-medium text-ink">
            {clientes.length === 0 ? "Aún no tienes clientes" : "No hay mascotas para pasear"}
          </p>
          <p className="max-w-xs text-sm text-muted">
            {clientes.length === 0
              ? "Agrega tu primer cliente y su mascota para empezar a registrar paseos."
              : "Agrega una mascota a tus clientes para empezar a registrar paseos."}
          </p>
          <Button type="button" onClick={() => void navigate("/clientes")}>
            {clientes.length === 0 ? "Agregar cliente" : "Ir a Clientes"}
          </Button>
        </div>
      )}

      <AnimatePresence>
        {modal && (
          <TerminarModalView
            modal={modal}
            horas={editedHoras}
            minutos={editedMinutos}
            onQuickSet={handleQuickSet}
            reduce={reduce}
            onHoras={setEditedHoras}
            onMinutos={setEditedMinutos}
            onCancel={() => setModal(null)}
            onConfirm={() => void handleConfirmTerminar()}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
