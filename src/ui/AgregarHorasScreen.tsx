import { type FormEvent, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAppState } from "@/app/AppState";

export function AgregarHorasScreen() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { clientes, agregarHoras } = useAppState();

  const [horas, setHoras] = useState("");
  const [nota, setNota] = useState("");
  const [error, setError] = useState<string | null>(null);

  const cliente = clientes.find((c) => c.id === id);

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
    setError(null);

    if (horas.trim() === "") {
      setError("Ingresa un número válido de horas.");
      return;
    }
    const parsed = parseFloat(horas);
    if (isNaN(parsed)) {
      setError("Ingresa un número válido de horas.");
      return;
    }
    if (parsed <= 0) {
      setError("Las horas deben ser positivas.");
      return;
    }

    await agregarHoras(clienteId, parsed, nota.trim() || undefined);
    void navigate(`/clientes/${clienteId}`);
  }

  return (
    <main>
      <button type="button" onClick={() => void navigate(`/clientes/${clienteId}`)}>
        ← Volver
      </button>

      <h1>Agregar horas</h1>
      <p>Cliente: <strong>{cliente.nombre}</strong></p>

      {error && (
        <p role="alert" style={{ color: "#c00" }}>
          {error}
        </p>
      )}

      <form onSubmit={(e) => void handleSubmit(e)}>
        <div>
          <label htmlFor="horas">Horas</label>
          <input
            id="horas"
            type="text"
            inputMode="decimal"
            value={horas}
            onChange={(e) => setHoras(e.target.value)}
            autoFocus
          />
        </div>
        <div>
          <label htmlFor="nota">Nota (opcional)</label>
          <input
            id="nota"
            type="text"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
          />
        </div>
        <div style={{ marginTop: "0.75rem" }}>
          <button type="submit">Guardar</button>
        </div>
      </form>
    </main>
  );
}
