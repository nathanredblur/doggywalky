import { type FormEvent, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import { useAppState } from "@/app/AppState";
import { Button } from "@/ui/components/Button";
import { EditIcon } from "@/ui/components/Icons";
import { listItemVariants, reducedListItemVariants, listStagger } from "@/ui/motion";
import { esPaseoActivo } from "@/domain/paseos";
import { formatearFecha } from "@/domain/fecha";
import type { Cliente, Mascota, Movimiento, TipoMovimiento } from "@/domain/types";
import { construirEnlaceWhatsApp } from "@/domain/whatsapp";

const SECTION_HEADER_CLASS = "text-xs font-semibold uppercase tracking-wide text-muted";
const FIELD_LABEL_CLASS = "text-sm font-medium text-body";
const FIELD_INPUT_CLASS =
  "w-full rounded-sm border border-hairline px-3 py-2.5 text-base text-ink " +
  "outline-none focus:border-ink";
const LINK_BUTTON_CLASS =
  "text-[13px] font-medium text-ink underline-offset-2 hover:underline";

function normalizarSignoHoras(horas: number, tipo: TipoMovimiento): number {
  if (tipo === "paseo") return -Math.abs(horas);
  if (tipo === "horas_agregadas") return Math.abs(horas);
  return horas;
}

interface MascotaEditFormProps {
  mascota: Mascota;
  onGuardar: (mascota: Mascota) => Promise<void>;
  onCancelar: () => void;
}

function MascotaEditForm({ mascota, onGuardar, onCancelar }: MascotaEditFormProps) {
  const [nombre, setNombre] = useState(mascota.nombre);
  const [notas, setNotas] = useState(mascota.notas ?? "");
  const [activa, setActiva] = useState(mascota.activa);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!nombre.trim()) return;
    const notasTrim = notas.trim();
    const actualizada: Mascota = { ...mascota, nombre: nombre.trim(), activa };
    if (notasTrim) {
      actualizada.notas = notasTrim;
    } else {
      delete actualizada.notas;
    }
    await onGuardar(actualizada);
  }

  return (
    <form onSubmit={(e) => void guardar(e)} className="mt-2 flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <label className={FIELD_LABEL_CLASS} htmlFor={`mascota-nombre-${mascota.id}`}>
          Nombre del perro
        </label>
        <input
          id={`mascota-nombre-${mascota.id}`}
          type="text"
          className={FIELD_INPUT_CLASS}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          autoFocus
          required
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label className={FIELD_LABEL_CLASS} htmlFor={`mascota-notas-${mascota.id}`}>
          Notas del perro
        </label>
        <textarea
          id={`mascota-notas-${mascota.id}`}
          className={`${FIELD_INPUT_CLASS} min-h-20 resize-y`}
          value={notas}
          onChange={(e) => setNotas(e.target.value)}
        />
      </div>
      <label
        htmlFor={`mascota-activa-${mascota.id}`}
        className="flex items-center gap-2 text-sm font-medium text-body"
      >
        <input
          id={`mascota-activa-${mascota.id}`}
          type="checkbox"
          className="size-4 accent-primary"
          checked={activa}
          onChange={(e) => setActiva(e.target.checked)}
        />
        Activa
      </label>
      <div className="flex gap-3">
        <Button type="submit" className="flex-1">
          Guardar
        </Button>
        <Button type="button" variant="secondary" className="flex-1" onClick={onCancelar}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

interface MascotasSectionProps {
  mascotas: Mascota[];
  showForm: boolean;
  editandoId: string | null;
  nuevoNombre: string;
  onNuevoNombre: (v: string) => void;
  onEditar: (id: string) => void;
  onGuardarEdicion: (m: Mascota) => Promise<void>;
  onCancelarEdicion: () => void;
  onSubmitNueva: (e: FormEvent) => void;
  onAbrirForm: () => void;
  onCancelarForm: () => void;
}

function MascotasSection(props: MascotasSectionProps) {
  const { mascotas, showForm, editandoId, nuevoNombre } = props;
  return (
    <section aria-label="Mascotas" className="mt-6 border-t border-hairline pt-4">
      <h2 className={SECTION_HEADER_CLASS}>Mascotas</h2>
      {mascotas.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Sin mascotas registradas.</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-2">
          {mascotas.map((m) => (
            <li key={m.id} className="rounded-md border border-hairline bg-canvas px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[15px] font-medium text-ink">
                  {m.nombre}
                  {!m.activa && <span className="ml-1 font-normal text-muted"> (inactiva)</span>}
                </span>
                <button
                  type="button"
                  aria-label={`Editar perro ${m.nombre}`}
                  onClick={() => props.onEditar(m.id)}
                  className={LINK_BUTTON_CLASS}
                >
                  Editar perro
                </button>
              </div>
              {m.notas && <p className="mt-1 text-[13px] text-muted">{m.notas}</p>}
              {editandoId === m.id && (
                <MascotaEditForm
                  mascota={m}
                  onGuardar={props.onGuardarEdicion}
                  onCancelar={props.onCancelarEdicion}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {showForm ? (
        <form onSubmit={props.onSubmitNueva} className="mt-3 flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <label className={FIELD_LABEL_CLASS} htmlFor="mascota-nombre-detail">
              Nombre del perro
            </label>
            <input
              id="mascota-nombre-detail"
              type="text"
              className={FIELD_INPUT_CLASS}
              value={nuevoNombre}
              onChange={(e) => props.onNuevoNombre(e.target.value)}
              autoFocus
              required
            />
          </div>
          <div className="flex gap-3">
            <Button type="submit" className="flex-1">
              Guardar perro
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="flex-1"
              onClick={props.onCancelarForm}
            >
              Cancelar
            </Button>
          </div>
        </form>
      ) : (
        <div className="mt-3">
          <Button type="button" variant="secondary" onClick={props.onAbrirForm}>
            Agregar perro
          </Button>
        </div>
      )}
    </section>
  );
}

interface MovimientoEditFormProps {
  horas: string;
  detalle: string;
  onHoras: (v: string) => void;
  onDetalle: (v: string) => void;
  onSubmit: (e: FormEvent) => void;
  onCancelar: () => void;
}

function MovimientoEditForm(props: MovimientoEditFormProps) {
  return (
    <form onSubmit={props.onSubmit} className="mt-3 flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <label className={FIELD_LABEL_CLASS}>
          Horas del movimiento
          <input
            type="number"
            step="0.1"
            className={`${FIELD_INPUT_CLASS} mt-1.5`}
            value={props.horas}
            onChange={(e) => props.onHoras(e.target.value)}
          />
        </label>
      </div>
      <div className="flex flex-col gap-1.5">
        <label className={FIELD_LABEL_CLASS}>
          Detalle
          <input
            type="text"
            className={`${FIELD_INPUT_CLASS} mt-1.5`}
            value={props.detalle}
            onChange={(e) => props.onDetalle(e.target.value)}
          />
        </label>
      </div>
      <div className="flex gap-3">
        <Button type="submit" className="flex-1">
          Guardar movimiento
        </Button>
        <Button type="button" variant="secondary" className="flex-1" onClick={props.onCancelar}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

interface MovimientoItemProps {
  mov: Movimiento;
  editando: boolean;
  editHoras: string;
  editDetalle: string;
  onEditHoras: (v: string) => void;
  onEditDetalle: (v: string) => void;
  onIniciar: () => void;
  onGuardar: (e: FormEvent) => void;
  onCancelar: () => void;
  onBorrar: () => void;
  reduce: boolean;
  index: number;
}

function MovimientoItem(props: MovimientoItemProps) {
  const { mov, editando, reduce, index } = props;
  const signo = mov.tipo === "horas_agregadas" ? "+" : "";
  return (
    <motion.li
      className="rounded-md border border-hairline bg-canvas px-4 py-3"
      variants={reduce ? reducedListItemVariants : listItemVariants}
      initial="initial"
      animate="enter"
      {...(reduce ? {} : { transition: { delay: index * listStagger } })}
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[15px] font-medium tabular-nums text-ink">
          {signo}
          {mov.horas.toFixed(1)} h
        </span>
        <span className="text-[13px] text-muted">
          {formatearFecha(mov.fechaHora)}
        </span>
      </div>
      <p className="mt-0.5 text-[13px] text-muted">
        <span>{mov.tipo}</span>
        {mov.detalle && (
          <>
            {" — "}
            <em className="not-italic text-body">{mov.detalle}</em>
          </>
        )}
      </p>
      {editando ? (
        <MovimientoEditForm
          horas={props.editHoras}
          detalle={props.editDetalle}
          onHoras={props.onEditHoras}
          onDetalle={props.onEditDetalle}
          onSubmit={props.onGuardar}
          onCancelar={props.onCancelar}
        />
      ) : (
        <div className="mt-2 flex gap-4">
          <button type="button" onClick={props.onIniciar} className={LINK_BUTTON_CLASS}>
            Editar movimiento
          </button>
          <button
            type="button"
            onClick={props.onBorrar}
            className="text-[13px] font-medium text-error underline-offset-2 hover:underline"
          >
            Borrar movimiento
          </button>
        </div>
      )}
    </motion.li>
  );
}

interface EnlaceWhatsAppUI {
  url: string;
  incompleto: boolean;
  label: string;
}

interface DetalleHeaderProps {
  nombre: string;
  saldo: number;
  estado: string;
  enMora: boolean;
  activo: boolean;
  enlacesWhatsApp: EnlaceWhatsAppUI[];
  onVolver: () => void;
  onEditar: () => void;
}

function DetalleHeader({
  nombre,
  saldo,
  estado,
  enMora,
  activo,
  enlacesWhatsApp,
  onVolver,
  onEditar,
}: DetalleHeaderProps) {
  const algunoIncompleto = enlacesWhatsApp.some((e) => e.incompleto);
  return (
    <>
      <button
        type="button"
        onClick={onVolver}
        className="mb-2 inline-flex min-h-11 items-center text-sm font-medium text-muted
          transition-colors hover:text-ink"
      >
        ← Volver
      </button>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="truncate text-[22px] font-semibold tracking-tight text-ink">
            {nombre}
          </h1>
          {!activo && (
            <span
              className="shrink-0 rounded-full bg-muted/10 px-2 py-0.5 text-[11px]
                font-semibold uppercase tracking-wide text-muted"
            >
              Inactivo
            </span>
          )}
          <button
            type="button"
            aria-label="Editar cliente"
            onClick={onEditar}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-full
              text-muted transition-colors hover:bg-surface-soft hover:text-ink
              focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <EditIcon />
          </button>
        </div>
        {enlacesWhatsApp.length > 0 && (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
            {enlacesWhatsApp.map((enlace) => (
              <a
                key={enlace.label}
                href={enlace.url}
                target="_blank"
                rel="noopener noreferrer"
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
      {enlacesWhatsApp.length === 0 && (
        <p className="mt-1 text-[13px] text-muted">
          Sin teléfono. Usa el lápiz de arriba para agregar uno y habilitar WhatsApp.
        </p>
      )}
      {algunoIncompleto && (
        <p className="mt-1 text-[13px] text-error">
          El número parece incompleto. Agrega el código de país +57 (Colombia).
        </p>
      )}
      <section aria-label="Saldo y estado" className="mt-2 flex items-center gap-3">
        <span
          aria-label={`saldo de ${nombre}`}
          className={`text-2xl font-semibold tabular-nums ${enMora ? "text-mora" : "text-ink"}`}
        >
          {saldo.toFixed(1)} h
        </span>
        <span
          aria-label={`estado de ${nombre}`}
          data-estado={estado}
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            enMora ? "bg-mora/10 text-mora" : "bg-al-dia/10 text-al-dia"
          }`}
        >
          {enMora ? "Debe horas" : "Saldo a favor"}
        </span>
      </section>
    </>
  );
}

interface MovimientosSectionProps {
  movimientos: Movimiento[];
  editandoMov: string | null;
  editHoras: string;
  editDetalle: string;
  onEditHoras: (v: string) => void;
  onEditDetalle: (v: string) => void;
  onIniciar: (mov: Movimiento) => void;
  onGuardar: (e: FormEvent, mov: Movimiento) => void;
  onCancelar: () => void;
  onBorrar: (movId: string) => void;
}

function MovimientosSection(props: MovimientosSectionProps) {
  const { movimientos } = props;
  const reduce = useReducedMotion() ?? false;
  return (
    <section aria-label="Movimientos del mes" className="mt-6 border-t border-hairline pt-4">
      <h2 className={SECTION_HEADER_CLASS}>Movimientos del mes</h2>
      {movimientos.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Sin movimientos este mes.</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-2">
          {movimientos.map((mov, index) => (
            <MovimientoItem
              key={mov.id}
              mov={mov}
              index={index}
              reduce={reduce}
              editando={props.editandoMov === mov.id}
              editHoras={props.editHoras}
              editDetalle={props.editDetalle}
              onEditHoras={props.onEditHoras}
              onEditDetalle={props.onEditDetalle}
              onIniciar={() => props.onIniciar(mov)}
              onGuardar={(e) => props.onGuardar(e, mov)}
              onCancelar={props.onCancelar}
              onBorrar={() => props.onBorrar(mov.id)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

interface AccionesSectionProps {
  activo: boolean;
  share: ShareState;
  onAgregarHoras: () => void;
  onShare: () => void;
  onCopiar: (link: string) => void;
  onToggleActivo: () => void;
}

function AccionesSection(props: AccionesSectionProps) {
  const { activo, share } = props;
  return (
    <section aria-label="Acciones" className="mt-6 border-t border-hairline pt-4">
      <h2 className={SECTION_HEADER_CLASS}>Acciones</h2>
      <div className="mt-3 flex flex-col gap-2">
        <Button type="button" variant="secondary" onClick={props.onAgregarHoras}>
          Agregar horas
        </Button>
        <Button
          type="button"
          variant="secondary"
          onClick={props.onShare}
          disabled={share.status === "sharing"}
        >
          {share.status === "sharing" ? "Compartiendo…" : "Compartir link"}
        </Button>
        <Button
          type="button"
          variant={activo ? "danger" : "secondary"}
          onClick={props.onToggleActivo}
        >
          {activo ? "Desactivar cliente" : "Activar cliente"}
        </Button>
      </div>
      {share.status === "done" && (
        <div
          role="status"
          className="mt-3 rounded-md border border-hairline bg-surface-soft p-3"
        >
          {share.copied ? (
            <p className="mb-1 text-sm font-medium text-al-dia">Link copiado ✓</p>
          ) : (
            <Button
              type="button"
              variant="secondary"
              className="mb-1"
              onClick={() => props.onCopiar(share.link)}
            >
              Copiar
            </Button>
          )}
          <p className="text-[13px] break-all text-body select-all">{share.link}</p>
        </div>
      )}
      {share.status === "error" && (
        <p role="alert" className="mt-3 text-sm font-medium text-error">
          No se pudo compartir el link: {share.message}
        </p>
      )}
    </section>
  );
}

interface ClienteDetailScreenProps {
  onShare?: (clienteId: string) => Promise<string>;
}

type ShareState =
  | { status: "idle" }
  | { status: "sharing" }
  | { status: "done"; link: string; copied: boolean }
  | { status: "error"; message: string };

async function copyToClipboard(link: string): Promise<boolean> {
  if (!navigator.clipboard?.writeText) return false;
  try {
    await navigator.clipboard.writeText(link);
    return true;
  } catch {
    return false;
  }
}

interface MascotaControllers {
  showForm: boolean;
  editandoId: string | null;
  nombre: string;
  setNombre: (v: string) => void;
  setEditandoId: (v: string | null) => void;
  abrirForm: () => void;
  cerrarForm: () => void;
  guardarNueva: (e: FormEvent) => Promise<void>;
  guardarEdicion: (m: Mascota) => Promise<void>;
}

interface MovimientoControllers {
  editandoId: string | null;
  horas: string;
  detalle: string;
  setHoras: (v: string) => void;
  setDetalle: (v: string) => void;
  cancelar: () => void;
  iniciar: (mov: Movimiento) => void;
  guardar: (e: FormEvent, mov: Movimiento) => Promise<void>;
  borrar: (movId: string) => Promise<void>;
}

interface ShareControllers {
  state: ShareState;
  compartir: () => Promise<void>;
  copiar: (link: string) => Promise<void>;
}

function useMascotaControllers(clienteId: string): MascotaControllers {
  const { agregarMascota, editarMascota } = useAppState();
  const [showForm, setShowForm] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [nombre, setNombre] = useState("");

  return {
    showForm,
    editandoId,
    nombre,
    setNombre,
    setEditandoId,
    abrirForm: () => setShowForm(true),
    cerrarForm: () => {
      setNombre("");
      setShowForm(false);
    },
    guardarNueva: async (e) => {
      e.preventDefault();
      if (!nombre.trim()) return;
      await agregarMascota({ clienteId, nombre: nombre.trim(), activa: true });
      setNombre("");
      setShowForm(false);
    },
    guardarEdicion: async (actualizada) => {
      await editarMascota(actualizada);
      setEditandoId(null);
    },
  };
}

function useMovimientoControllers(): MovimientoControllers {
  const { editarMovimiento, anularMovimiento } = useAppState();
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [horas, setHoras] = useState("");
  const [detalle, setDetalle] = useState("");

  return {
    editandoId,
    horas,
    detalle,
    setHoras,
    setDetalle,
    cancelar: () => setEditandoId(null),
    iniciar: (mov) => {
      setEditandoId(mov.id);
      setHoras(String(mov.horas));
      setDetalle(mov.detalle ?? "");
    },
    guardar: async (e, mov) => {
      e.preventDefault();
      const parsed = Number.parseFloat(horas);
      if (Number.isNaN(parsed)) return;
      const horasConSigno = normalizarSignoHoras(parsed, mov.tipo);
      await editarMovimiento(mov.id, { horas: horasConSigno, detalle: detalle.trim() });
      setEditandoId(null);
    },
    borrar: async (movId) => {
      if (!window.confirm("¿Borrar este movimiento?")) return;
      await anularMovimiento(movId);
    },
  };
}

function useShareControllers(
  clienteId: string,
  onShare: ClienteDetailScreenProps["onShare"],
): ShareControllers {
  const [state, setState] = useState<ShareState>({ status: "idle" });

  return {
    state,
    compartir: async () => {
      if (!onShare) return;
      setState({ status: "sharing" });
      try {
        const link = await onShare(clienteId);
        const copied = await copyToClipboard(link);
        setState({ status: "done", link, copied });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Error desconocido";
        setState({ status: "error", message });
      }
    },
    copiar: async (link) => {
      const copied = await copyToClipboard(link);
      setState({ status: "done", link, copied });
    },
  };
}

interface ClienteDetailContentProps {
  cliente: Cliente;
  onShare: ClienteDetailScreenProps["onShare"];
}

function ClienteDetailContent({ cliente, onShare }: ClienteDetailContentProps) {
  const navigate = useNavigate();
  const { mascotas, movimientosMes, saldoDe, estadoDe, editarCliente } = useAppState();
  const clienteId = cliente.id;
  const mascotaCtl = useMascotaControllers(clienteId);
  const movCtl = useMovimientoControllers();
  const shareCtl = useShareControllers(clienteId, onShare);

  // No default text here: the detail buttons just open the chat (unlike the
  // Paseos "ya salgo" notification, which carries the configurable message).
  const enlacesWhatsApp = [cliente.telefono, cliente.telefono2]
    .map((t) => t?.trim())
    .filter((t): t is string => Boolean(t))
    .map((t, i) => ({
      ...construirEnlaceWhatsApp(t),
      label: i === 0 ? "WhatsApp" : "WhatsApp 2",
    }));
  const estado = estadoDe(clienteId);
  const enMora = estado === "mora";
  const mascotasCliente = mascotas.filter((m) => m.clienteId === clienteId);
  const movimientos = movimientosMes
    .filter((m) => m.clienteId === clienteId && m.anulado !== true && !esPaseoActivo(m))
    .toSorted((a, b) => b.fechaHora.localeCompare(a.fechaHora));

  return (
    <div className="mx-auto max-w-[600px] p-4">
      <DetalleHeader
        nombre={cliente.nombre}
        saldo={saldoDe(clienteId)}
        estado={estado}
        enMora={enMora}
        activo={cliente.activo}
        enlacesWhatsApp={enlacesWhatsApp}
        onVolver={() => void navigate("/clientes")}
        onEditar={() => void navigate(`/clientes/${clienteId}/editar`)}
      />

      <MascotasSection
        mascotas={mascotasCliente}
        showForm={mascotaCtl.showForm}
        editandoId={mascotaCtl.editandoId}
        nuevoNombre={mascotaCtl.nombre}
        onNuevoNombre={mascotaCtl.setNombre}
        onEditar={mascotaCtl.setEditandoId}
        onGuardarEdicion={mascotaCtl.guardarEdicion}
        onCancelarEdicion={() => mascotaCtl.setEditandoId(null)}
        onSubmitNueva={(e) => void mascotaCtl.guardarNueva(e)}
        onAbrirForm={mascotaCtl.abrirForm}
        onCancelarForm={mascotaCtl.cerrarForm}
      />

      <MovimientosSection
        movimientos={movimientos}
        editandoMov={movCtl.editandoId}
        editHoras={movCtl.horas}
        editDetalle={movCtl.detalle}
        onEditHoras={movCtl.setHoras}
        onEditDetalle={movCtl.setDetalle}
        onIniciar={movCtl.iniciar}
        onGuardar={(e, mov) => void movCtl.guardar(e, mov)}
        onCancelar={movCtl.cancelar}
        onBorrar={(movId) => void movCtl.borrar(movId)}
      />

      <AccionesSection
        activo={cliente.activo}
        share={shareCtl.state}
        onAgregarHoras={() => void navigate(`/clientes/${clienteId}/agregar-horas`)}
        onShare={() => void shareCtl.compartir()}
        onCopiar={(link) => void shareCtl.copiar(link)}
        onToggleActivo={() => {
          if (
            cliente.activo &&
            !window.confirm(`¿Desactivar a ${cliente.nombre}? Podrás reactivarlo luego.`)
          ) {
            return;
          }
          void editarCliente({ ...cliente, activo: !cliente.activo });
        }}
      />
    </div>
  );
}

export function ClienteDetailScreen({ onShare }: ClienteDetailScreenProps) {
  const { id } = useParams<{ id: string }>();
  const { clientes } = useAppState();
  const cliente = clientes.find((c) => c.id === id);

  if (!cliente) {
    return (
      <div className="mx-auto max-w-[600px] p-4">
        <p className="text-sm text-muted">Cliente no encontrado.</p>
      </div>
    );
  }

  return <ClienteDetailContent cliente={cliente} onShare={onShare} />;
}
