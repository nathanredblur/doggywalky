import { type FormEvent, useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAppState } from "@/app/AppState";
import { Button } from "@/ui/components/Button";
import type { Cliente } from "@/domain/types";

const FIELD_LABEL_CLASS = "text-sm font-medium text-body";
const FIELD_INPUT_CLASS =
  "w-full rounded-sm border border-hairline px-3 py-2.5 text-base text-ink " +
  "outline-none focus:border-ink";

// Sets the trimmed value on the client, or deletes the key when the field is
// empty (optional string keys only).
function setOrDelete(cliente: Cliente, key: "telefono" | "telefono2" | "notas", value: string) {
  const trimmed = value.trim();
  if (trimmed) cliente[key] = trimmed;
  else delete cliente[key];
}

export function ClienteEditarScreen() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { clientes, editarCliente } = useAppState();

  const cliente = clientes.find((c) => c.id === id);

  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [telefono2, setTelefono2] = useState("");
  const [notas, setNotas] = useState("");
  const [activo, setActivo] = useState(true);

  // Pre-fill the form once per client id. Keying on the object reference would
  // re-run on every background reload (AppState reloads on mount and on
  // focus/visibility), clobbering edits in progress with the stored values.
  const prefilledId = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (cliente && prefilledId.current !== cliente.id) {
      prefilledId.current = cliente.id;
      setNombre(cliente.nombre);
      setTelefono(cliente.telefono ?? "");
      setTelefono2(cliente.telefono2 ?? "");
      setNotas(cliente.notas ?? "");
      setActivo(cliente.activo);
    }
  }, [cliente]);

  if (!cliente) {
    return (
      <div className="mx-auto max-w-[600px] p-4">
        <p className="text-sm text-muted">Cliente no encontrado.</p>
      </div>
    );
  }

  const clienteId = cliente.id;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!nombre.trim()) return;
    const updated: Cliente = { ...cliente!, nombre: nombre.trim(), activo };
    // Assign when present, delete when cleared — so emptying a field actually
    // removes it instead of keeping the spread-in previous value.
    setOrDelete(updated, "telefono", telefono);
    setOrDelete(updated, "telefono2", telefono2);
    setOrDelete(updated, "notas", notas);
    await editarCliente(updated);
    void navigate(`/clientes/${clienteId}`);
  }

  return (
    <div className="mx-auto max-w-[600px] p-4">
      <button
        type="button"
        onClick={() => void navigate(`/clientes/${clienteId}`)}
        className="mb-2 inline-flex min-h-11 items-center text-sm font-medium text-muted
          transition-colors hover:text-ink"
      >
        ← Volver
      </button>

      <h1 className="text-[22px] font-semibold tracking-tight text-ink">Editar cliente</h1>

      <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <label className={FIELD_LABEL_CLASS} htmlFor="edit-nombre">
            Nombre
          </label>
          <input
            id="edit-nombre"
            type="text"
            className={FIELD_INPUT_CLASS}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            autoFocus
            required
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className={FIELD_LABEL_CLASS} htmlFor="edit-telefono">
            Teléfono
          </label>
          <input
            id="edit-telefono"
            type="text"
            className={FIELD_INPUT_CLASS}
            value={telefono}
            onChange={(e) => setTelefono(e.target.value)}
            placeholder="+57 300 123 4567"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className={FIELD_LABEL_CLASS} htmlFor="edit-telefono2">
            Teléfono 2
          </label>
          <input
            id="edit-telefono2"
            type="text"
            className={FIELD_INPUT_CLASS}
            value={telefono2}
            onChange={(e) => setTelefono2(e.target.value)}
            placeholder="+57 300 765 4321"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className={FIELD_LABEL_CLASS} htmlFor="edit-notas">
            Notas
          </label>
          <textarea
            id="edit-notas"
            className={`${FIELD_INPUT_CLASS} min-h-20 resize-y`}
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
          />
        </div>
        <label
          htmlFor="edit-activo"
          className="flex items-center gap-2 text-sm font-medium text-body"
        >
          <input
            id="edit-activo"
            type="checkbox"
            className="size-4 accent-primary"
            checked={activo}
            onChange={(e) => setActivo(e.target.checked)}
          />
          Activo
        </label>
        <div className="mt-1 flex gap-3">
          <Button type="submit" className="flex-1">
            Guardar
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="flex-1"
            onClick={() => void navigate(`/clientes/${clienteId}`)}
          >
            Cancelar
          </Button>
        </div>
      </form>
    </div>
  );
}
