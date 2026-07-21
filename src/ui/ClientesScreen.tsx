import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAppState } from "@/app/AppState";

interface ClienteFormState {
  nombre: string;
}

interface MascotaFormState {
  clienteId: string;
  nombre: string;
}

export function ClientesScreen() {
  const { clientes, mascotas, saldoDe, estadoDe, agregarCliente, agregarMascota } = useAppState();
  const navigate = useNavigate();

  const [showClienteForm, setShowClienteForm] = useState(false);
  const [clienteForm, setClienteForm] = useState<ClienteFormState>({ nombre: "" });

  const [showMascotaForm, setShowMascotaForm] = useState(false);
  const [mascotaForm, setMascotaForm] = useState<MascotaFormState>({ clienteId: "", nombre: "" });

  async function handleGuardarCliente(e: React.FormEvent) {
    e.preventDefault();
    if (!clienteForm.nombre.trim()) return;
    await agregarCliente({ nombre: clienteForm.nombre.trim(), activo: true });
    setClienteForm({ nombre: "" });
    setShowClienteForm(false);
  }

  async function handleGuardarMascota(e: React.FormEvent) {
    e.preventDefault();
    if (!mascotaForm.clienteId || !mascotaForm.nombre.trim()) return;
    await agregarMascota({
      clienteId: mascotaForm.clienteId,
      nombre: mascotaForm.nombre.trim(),
      activa: true,
    });
    setMascotaForm({ clienteId: "", nombre: "" });
    setShowMascotaForm(false);
  }

  return (
    <main>
      <h1>Clientes</h1>

      <section aria-label="Lista de clientes">
        {clientes.length === 0 && (
          <p>No hay clientes aún. Agrega el primero.</p>
        )}
        <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {clientes.map((cliente) => {
            const saldo = saldoDe(cliente.id);
            const estado = estadoDe(cliente.id);
            const mascotasCliente = mascotas.filter((m) => m.clienteId === cliente.id);
            return (
              <li key={cliente.id} style={{ marginBottom: "0.75rem", borderBottom: "1px solid #eee", paddingBottom: "0.5rem" }}>
                <button
                  type="button"
                  onClick={() => void navigate(`/clientes/${cliente.id}`)}
                  style={{ background: "none", border: "none", cursor: "pointer", textAlign: "left", width: "100%", padding: "0.25rem 0" }}
                  aria-label={cliente.nombre}
                >
                  <span style={{ fontWeight: "bold", fontSize: "1rem" }}>{cliente.nombre}</span>
                  {" "}
                  <span
                    aria-label={`estado de ${cliente.nombre}`}
                    style={{ fontSize: "0.85rem", color: estado === "mora" ? "#c00" : "#080" }}
                  >
                    {estado === "mora" ? "mora" : "al día"}
                  </span>
                  {" — "}
                  <span aria-label={`saldo de ${cliente.nombre}`}>
                    {saldo.toFixed(1)} h
                  </span>
                  {mascotasCliente.length > 0 && (
                    <span style={{ fontSize: "0.8rem", color: "#666", marginLeft: "0.5rem" }}>
                      ({mascotasCliente.map((m) => m.nombre).join(", ")})
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-label="Acciones">
        {!showClienteForm && !showMascotaForm && (
          <div style={{ display: "flex", gap: "0.5rem", marginTop: "1rem" }}>
            <button type="button" onClick={() => setShowClienteForm(true)}>
              Agregar cliente
            </button>
            <button type="button" onClick={() => setShowMascotaForm(true)}>
              Agregar mascota
            </button>
          </div>
        )}

        {showClienteForm && (
          <form onSubmit={(e) => void handleGuardarCliente(e)} style={{ marginTop: "1rem" }}>
            <h2>Nuevo cliente</h2>
            <div>
              <label htmlFor="cliente-nombre">Nombre del cliente</label>
              <input
                id="cliente-nombre"
                type="text"
                value={clienteForm.nombre}
                onChange={(e) => setClienteForm({ nombre: e.target.value })}
                autoFocus
                required
              />
            </div>
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.5rem" }}>
              <button type="submit">Guardar</button>
              <button
                type="button"
                onClick={() => {
                  setClienteForm({ nombre: "" });
                  setShowClienteForm(false);
                }}
              >
                Cancelar
              </button>
            </div>
          </form>
        )}

        {showMascotaForm && (
          <form onSubmit={(e) => void handleGuardarMascota(e)} style={{ marginTop: "1rem" }}>
            <h2>Nueva mascota</h2>
            <div>
              <label htmlFor="mascota-cliente">Cliente</label>
              <select
                id="mascota-cliente"
                value={mascotaForm.clienteId}
                onChange={(e) => setMascotaForm((prev) => ({ ...prev, clienteId: e.target.value }))}
                required
              >
                <option value="">Seleccionar cliente…</option>
                {clientes.map((c) => (
                  <option key={c.id} value={c.id}>{c.nombre}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="mascota-nombre">Nombre de la mascota</label>
              <input
                id="mascota-nombre"
                type="text"
                value={mascotaForm.nombre}
                onChange={(e) => setMascotaForm((prev) => ({ ...prev, nombre: e.target.value }))}
                required
              />
            </div>
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.5rem" }}>
              <button type="submit">Guardar mascota</button>
              <button
                type="button"
                onClick={() => {
                  setMascotaForm({ clienteId: "", nombre: "" });
                  setShowMascotaForm(false);
                }}
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
      </section>
    </main>
  );
}
