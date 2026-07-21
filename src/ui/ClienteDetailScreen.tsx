import { type FormEvent, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAppState } from "@/app/AppState";

interface ClienteDetailScreenProps {
  onShare?: (clienteId: string) => Promise<void>;
}

export function ClienteDetailScreen({ onShare }: ClienteDetailScreenProps) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { clientes, mascotas, movimientosMes, saldoDe, estadoDe, agregarMascota } = useAppState();

  const [showMascotaForm, setShowMascotaForm] = useState(false);
  const [mascotaNombre, setMascotaNombre] = useState("");

  const cliente = clientes.find((c) => c.id === id);

  if (!cliente) {
    return (
      <main>
        <p>Cliente no encontrado.</p>
      </main>
    );
  }

  const clienteId = cliente.id;
  const saldo = saldoDe(clienteId);
  const estado = estadoDe(clienteId);
  const mascotasCliente = mascotas.filter((m) => m.clienteId === clienteId);
  const movimientos = movimientosMes.filter((m) => m.clienteId === clienteId);

  async function handleShare() {
    if (onShare) {
      await onShare(clienteId);
    }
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
              <li key={m.id}>{m.nombre}{!m.activa && " (inactiva)"}</li>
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
          <button
            type="button"
            onClick={() => void handleShare()}
          >
            Compartir link
          </button>
          <button
            type="button"
            onClick={() => void navigate(`/clientes/${clienteId}/editar`)}
          >
            Editar
          </button>
        </div>
      </section>
    </main>
  );
}
