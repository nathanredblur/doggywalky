import { type FormEvent, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAppState } from "@/app/AppState";
import { esPaseoActivo } from "@/domain/paseos";
import type { Mascota, TipoMovimiento } from "@/domain/types";
import { MENSAJE_WHATSAPP_DEFECTO, construirEnlaceWhatsApp } from "@/domain/whatsapp";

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
    <form onSubmit={(e) => void guardar(e)} style={{ marginTop: "0.5rem" }}>
      <div>
        <label htmlFor={`mascota-nombre-${mascota.id}`}>Nombre del perro</label>
        <input
          id={`mascota-nombre-${mascota.id}`}
          type="text"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          autoFocus
          required
        />
      </div>
      <div>
        <label htmlFor={`mascota-notas-${mascota.id}`}>Notas del perro</label>
        <textarea
          id={`mascota-notas-${mascota.id}`}
          value={notas}
          onChange={(e) => setNotas(e.target.value)}
        />
      </div>
      <div>
        <label htmlFor={`mascota-activa-${mascota.id}`}>
          <input
            id={`mascota-activa-${mascota.id}`}
            type="checkbox"
            checked={activa}
            onChange={(e) => setActiva(e.target.checked)}
          />{" "}
          Activa
        </label>
      </div>
      <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.25rem", flexWrap: "wrap" }}>
        <button type="submit">Guardar</button>
        <button type="button" onClick={onCancelar}>
          Cancelar
        </button>
      </div>
    </form>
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

export function ClienteDetailScreen({ onShare }: ClienteDetailScreenProps) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    clientes,
    mascotas,
    movimientosMes,
    saldoDe,
    estadoDe,
    agregarMascota,
    editarMascota,
    editarMovimiento,
    anularMovimiento,
  } = useAppState();

  const [showMascotaForm, setShowMascotaForm] = useState(false);
  const [editandoMascota, setEditandoMascota] = useState<string | null>(null);
  const [mascotaNombre, setMascotaNombre] = useState("");
  const [share, setShare] = useState<ShareState>({ status: "idle" });
  const [editandoMov, setEditandoMov] = useState<string | null>(null);
  const [editHoras, setEditHoras] = useState("");
  const [editDetalle, setEditDetalle] = useState("");

  const cliente = clientes.find((c) => c.id === id);

  if (!cliente) {
    return (
      <main>
        <p>Cliente no encontrado.</p>
      </main>
    );
  }

  const clienteId = cliente.id;
  const telefono = cliente.telefono?.trim() ?? "";
  const enlaceWhatsApp = telefono
    ? construirEnlaceWhatsApp(telefono, MENSAJE_WHATSAPP_DEFECTO)
    : null;
  const saldo = saldoDe(clienteId);
  const estado = estadoDe(clienteId);
  const mascotasCliente = mascotas.filter((m) => m.clienteId === clienteId);
  const movimientos = movimientosMes
    .filter(
      (m) => m.clienteId === clienteId && m.anulado !== true && !esPaseoActivo(m),
    )
    .toSorted((a, b) => b.fechaHora.localeCompare(a.fechaHora));

  function iniciarEdicion(movId: string, horas: number, detalle?: string) {
    setEditandoMov(movId);
    setEditHoras(String(horas));
    setEditDetalle(detalle ?? "");
  }

  async function handleGuardarMovimiento(
    e: FormEvent,
    movId: string,
    tipo: TipoMovimiento,
  ) {
    e.preventDefault();
    const horas = Number.parseFloat(editHoras);
    if (Number.isNaN(horas)) return;
    const horasConSigno = normalizarSignoHoras(horas, tipo);
    await editarMovimiento(movId, { horas: horasConSigno, detalle: editDetalle.trim() });
    setEditandoMov(null);
  }

  async function handleBorrarMovimiento(movId: string) {
    if (!window.confirm("¿Borrar este movimiento?")) return;
    await anularMovimiento(movId);
  }

  async function handleShare() {
    if (!onShare) return;
    setShare({ status: "sharing" });
    try {
      const link = await onShare(clienteId);
      const copied = await copyToClipboard(link);
      setShare({ status: "done", link, copied });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Error desconocido";
      setShare({ status: "error", message });
    }
  }

  async function handleCopiar(link: string) {
    const copied = await copyToClipboard(link);
    setShare({ status: "done", link, copied });
  }

  async function handleGuardarMascota(e: FormEvent) {
    e.preventDefault();
    if (!mascotaNombre.trim()) return;
    await agregarMascota({ clienteId, nombre: mascotaNombre.trim(), activa: true });
    setMascotaNombre("");
    setShowMascotaForm(false);
  }

  return (
    <main>
      <button type="button" onClick={() => void navigate("/clientes")} style={{ marginBottom: "0.5rem" }}>
        ← Volver
      </button>

      <h1>{cliente.nombre}</h1>

      <section aria-label="Saldo y estado">
        <p>
          <strong>Saldo:</strong>{" "}
          <span aria-label={`saldo de ${cliente.nombre}`}>{saldo.toFixed(1)} h</span>
        </p>
        <p>
          <strong>Estado:</strong>{" "}
          <span
            aria-label={`estado de ${cliente.nombre}`}
            style={{ color: estado === "mora" ? "#c00" : "#080" }}
          >
            {estado === "mora" ? "mora" : "al día"}
          </span>
        </p>
      </section>

      <section aria-label="Mascotas">
        <h2>Mascotas</h2>
        {mascotasCliente.length === 0 ? (
          <p>Sin mascotas registradas.</p>
        ) : (
          <ul>
            {mascotasCliente.map((m) => (
              <li key={m.id}>
                <span>
                  {m.nombre}
                  {!m.activa && " (inactiva)"}
                </span>{" "}
                <button
                  type="button"
                  aria-label={`Editar perro ${m.nombre}`}
                  onClick={() => setEditandoMascota(m.id)}
                >
                  Editar perro
                </button>
                {m.notas && (
                  <div style={{ fontSize: "13px", color: "#6b7280" }}>{m.notas}</div>
                )}
                {editandoMascota === m.id && (
                  <MascotaEditForm
                    mascota={m}
                    onGuardar={async (actualizada) => {
                      await editarMascota(actualizada);
                      setEditandoMascota(null);
                    }}
                    onCancelar={() => setEditandoMascota(null)}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
        {showMascotaForm ? (
          <form onSubmit={(e) => void handleGuardarMascota(e)} style={{ marginTop: "0.5rem" }}>
            <div>
              <label htmlFor="mascota-nombre-detail">Nombre del perro</label>
              <input
                id="mascota-nombre-detail"
                type="text"
                value={mascotaNombre}
                onChange={(e) => setMascotaNombre(e.target.value)}
                autoFocus
                required
              />
            </div>
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.25rem" }}>
              <button type="submit">Guardar perro</button>
              <button
                type="button"
                onClick={() => {
                  setMascotaNombre("");
                  setShowMascotaForm(false);
                }}
              >
                Cancelar
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setShowMascotaForm(true)}
            style={{ marginTop: "0.5rem" }}
          >
            Agregar perro
          </button>
        )}
      </section>

      <section aria-label="Movimientos del mes">
        <h2>Movimientos del mes</h2>
        {movimientos.length === 0 ? (
          <p>Sin movimientos este mes.</p>
        ) : (
          <ul>
            {movimientos.map((mov) => (
              <li key={mov.id}>
                <span>
                  {mov.tipo === "horas_agregadas" ? "+" : ""}{mov.horas.toFixed(1)} h
                </span>
                {" — "}
                <span>{mov.tipo}</span>
                {mov.detalle && <> — <em>{mov.detalle}</em></>}
                {" "}
                <small style={{ color: "#666" }}>
                  {new Date(mov.fechaHora).toLocaleDateString("es-AR")}
                </small>
                {editandoMov === mov.id ? (
                  <form
                    onSubmit={(e) => void handleGuardarMovimiento(e, mov.id, mov.tipo)}
                    style={{
                      display: "flex",
                      gap: "0.5rem",
                      marginTop: "0.25rem",
                      flexWrap: "wrap",
                    }}
                  >
                    <label>
                      Horas del movimiento
                      <input
                        type="number"
                        step="0.1"
                        value={editHoras}
                        onChange={(e) => setEditHoras(e.target.value)}
                      />
                    </label>
                    <label>
                      Detalle
                      <input
                        type="text"
                        value={editDetalle}
                        onChange={(e) => setEditDetalle(e.target.value)}
                      />
                    </label>
                    <button type="submit">Guardar movimiento</button>
                    <button type="button" onClick={() => setEditandoMov(null)}>
                      Cancelar
                    </button>
                  </form>
                ) : (
                  <span style={{ marginLeft: "0.5rem" }}>
                    <button
                      type="button"
                      onClick={() => iniciarEdicion(mov.id, mov.horas, mov.detalle)}
                    >
                      Editar movimiento
                    </button>
                    {" "}
                    <button
                      type="button"
                      onClick={() => void handleBorrarMovimiento(mov.id)}
                    >
                      Borrar movimiento
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Acciones">
        <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", marginTop: "1rem" }}>
          <button
            type="button"
            onClick={() => void navigate(`/clientes/${clienteId}/agregar-horas`)}
          >
            Agregar horas
          </button>
          {enlaceWhatsApp ? (
            <a
              href={enlaceWhatsApp.url}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: "block",
                textAlign: "center",
                padding: "0.5rem",
                border: "1px solid #25d366",
                borderRadius: "4px",
                color: "#075e54",
                textDecoration: "none",
              }}
            >
              WhatsApp
            </a>
          ) : (
            <p style={{ margin: 0, padding: "0.5rem", color: "#a60", fontSize: "0.9rem" }}>
              Sin teléfono. Usa el botón Editar para agregar uno y habilitar WhatsApp.
            </p>
          )}
          {enlaceWhatsApp?.incompleto && (
            <p style={{ margin: 0, color: "#a60", fontSize: "0.9rem" }}>
              El número parece incompleto. Agrega el código de país +57 (Colombia).
            </p>
          )}
          <button
            type="button"
            onClick={() => void handleShare()}
            disabled={share.status === "sharing"}
          >
            {share.status === "sharing" ? "Compartiendo…" : "Compartir link"}
          </button>
          <button
            type="button"
            onClick={() => void navigate(`/clientes/${clienteId}/editar`)}
          >
            Editar
          </button>
        </div>
        {share.status === "done" && (
          <div
            role="status"
            style={{
              marginTop: "0.75rem",
              padding: "0.5rem",
              border: "1px solid #ccc",
              borderRadius: "4px",
            }}
          >
            {share.copied ? (
              <p style={{ margin: "0 0 0.25rem", color: "#0a0" }}>Link copiado ✓</p>
            ) : (
              <button
                type="button"
                onClick={() => void handleCopiar(share.link)}
                style={{ marginBottom: "0.25rem" }}
              >
                Copiar
              </button>
            )}
            <p style={{ margin: 0, wordBreak: "break-all", userSelect: "all" }}>{share.link}</p>
          </div>
        )}
        {share.status === "error" && (
          <p role="alert" style={{ marginTop: "0.75rem", color: "#c00" }}>
            No se pudo compartir el link: {share.message}
          </p>
        )}
      </section>
    </main>
  );
}
