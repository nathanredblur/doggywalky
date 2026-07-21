import { type FormEvent, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAppState } from "@/app/AppState";
import { Button } from "@/ui/components/Button";

const FIELD_LABEL_CLASS = "text-sm font-medium text-body";
const FIELD_INPUT_CLASS =
  "w-full rounded-sm border border-hairline px-3 py-2.5 text-base text-ink " +
  "outline-none focus:border-ink";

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
      <main className="mx-auto max-w-[600px] p-4">
        <p className="text-sm text-muted">Cliente no encontrado.</p>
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
    <main className="mx-auto max-w-[600px] p-4">
      <button
        type="button"
        onClick={() => void navigate(`/clientes/${clienteId}`)}
        className="mb-2 inline-flex min-h-11 items-center text-sm font-medium text-muted
          transition-colors hover:text-ink"
      >
        ← Volver
      </button>

      <h1 className="text-[22px] font-semibold tracking-tight text-ink">Agregar horas</h1>
      <p className="mt-1 text-sm text-muted">
        Cliente: <strong className="font-medium text-ink">{cliente.nombre}</strong>
      </p>

      {error && (
        <p role="alert" className="mt-3 text-sm font-medium text-error">
          {error}
        </p>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <label className={FIELD_LABEL_CLASS} htmlFor="horas">
            Horas
          </label>
          <input
            id="horas"
            type="text"
            inputMode="decimal"
            className={FIELD_INPUT_CLASS}
            value={horas}
            onChange={(e) => setHoras(e.target.value)}
            autoFocus
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className={FIELD_LABEL_CLASS} htmlFor="nota">
            Nota (opcional)
          </label>
          <input
            id="nota"
            type="text"
            className={FIELD_INPUT_CLASS}
            value={nota}
            onChange={(e) => setNota(e.target.value)}
          />
        </div>
        <div className="mt-1">
          <Button type="submit" className="w-full">
            Guardar
          </Button>
        </div>
      </form>
    </main>
  );
}
