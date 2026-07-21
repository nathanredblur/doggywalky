import { type FormEvent, useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAppState } from "@/app/AppState";
import type { Cliente } from "@/domain/types";

export function ClienteEditarScreen() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { clientes, editarCliente } = useAppState();

  const cliente = clientes.find((c) => c.id === id);

  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [notas, setNotas] = useState("");
  const [activo, setActivo] = useState(true);

  useEffect(() => {
    if (cliente) {
      setNombre(cliente.nombre);
      setTelefono(cliente.telefono ?? "");
      setNotas(cliente.notas ?? "");
      setActivo(cliente.activo);
    }
  }, [cliente]);

  if (!cliente) {
    return (
      <main>
        <p>Cliente no encontrado.</p>
      </main>
    );
  }

  const clienteId = cliente.id;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!nombre.trim()) return;
    const updated: Cliente = {
      ...cliente!,
      nombre: nombre.trim(),
      ...(telefono.trim() ? { telefono: telefono.trim() } : {}),
      ...(notas.trim() ? { notas: notas.trim() } : {}),
      activo,
    };
    await editarCliente(updated);
    void navigate(`/clientes/${clienteId}`);
  }

  return (
    <main>
      <button
        type="button"
        onClick={() => void navigate(`/clientes/${clienteId}`)}
        style={{ marginBottom: "0.5rem" }}
      >
        ← Volver
      </button>

      <h1>Editar cliente</h1>

      <form onSubmit={(e) => void handleSubmit(e)}>
        <div>
          <label htmlFor="edit-nombre">Nombre</label>
          <input
            id="edit-nombre"
            type="text"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            autoFocus
            required
          />
        </div>
        <div>
          <label htmlFor="edit-telefono">Teléfono</label>
          <input
            id="edit-telefono"
            type="text"
            value={telefono}
            onChange={(e) => setTelefono(e.target.value)}
            placeholder="+57 300 123 4567"
          />
        </div>
        <div>
          <label htmlFor="edit-notas">Notas</label>
          <textarea
            id="edit-notas"
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="edit-activo">
            <input
              id="edit-activo"
              type="checkbox"
              checked={activo}
              onChange={(e) => setActivo(e.target.checked)}
            />
            {" "}Activo
          </label>
        </div>
        <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.5rem" }}>
          <button type="submit">Guardar</button>
          <button
            type="button"
            onClick={() => void navigate(`/clientes/${clienteId}`)}
          >
            Cancelar
          </button>
        </div>
      </form>
    </main>
  );
}
