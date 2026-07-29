import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import { useAppState } from "@/app/AppState";
import { Button } from "@/ui/components/Button";
import { listItemVariants, reducedListItemVariants, listStagger } from "@/ui/motion";

interface ClienteFormState {
  nombre: string;
}

interface MascotaFormState {
  clienteId: string;
  nombre: string;
}

const FIELD_LABEL_CLASS = "text-sm font-medium text-body";
const FIELD_INPUT_CLASS =
  "w-full rounded-sm border border-hairline px-3 py-2.5 text-base text-ink " +
  "outline-none focus:border-ink";

interface ClienteFormProps {
  form: ClienteFormState;
  onChange: (form: ClienteFormState) => void;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}

function NuevoClienteForm({ form, onChange, onSubmit, onCancel }: ClienteFormProps) {
  return (
    <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-3">
      <h2 className="text-base font-semibold text-ink">Nuevo cliente</h2>
      <div className="flex flex-col gap-1.5">
        <label className={FIELD_LABEL_CLASS} htmlFor="cliente-nombre">
          Nombre del cliente
        </label>
        <input
          id="cliente-nombre"
          type="text"
          className={FIELD_INPUT_CLASS}
          value={form.nombre}
          onChange={(e) => onChange({ nombre: e.target.value })}
          autoFocus
          required
        />
      </div>
      <div className="flex gap-3">
        <Button type="submit" className="flex-1">
          Guardar
        </Button>
        <Button type="button" variant="secondary" className="flex-1" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

interface MascotaFormProps {
  form: MascotaFormState;
  clientes: { id: string; nombre: string }[];
  onChange: (updater: (prev: MascotaFormState) => MascotaFormState) => void;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}

function NuevaMascotaForm({ form, clientes, onChange, onSubmit, onCancel }: MascotaFormProps) {
  return (
    <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-3">
      <h2 className="text-base font-semibold text-ink">Nueva mascota</h2>
      <div className="flex flex-col gap-1.5">
        <label className={FIELD_LABEL_CLASS} htmlFor="mascota-cliente">
          Cliente
        </label>
        <select
          id="mascota-cliente"
          className={FIELD_INPUT_CLASS}
          value={form.clienteId}
          onChange={(e) => onChange((prev) => ({ ...prev, clienteId: e.target.value }))}
          required
        >
          <option value="">Seleccionar cliente…</option>
          {clientes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1.5">
        <label className={FIELD_LABEL_CLASS} htmlFor="mascota-nombre">
          Nombre de la mascota
        </label>
        <input
          id="mascota-nombre"
          type="text"
          className={FIELD_INPUT_CLASS}
          value={form.nombre}
          onChange={(e) => onChange((prev) => ({ ...prev, nombre: e.target.value }))}
          required
        />
      </div>
      <div className="flex gap-3">
        <Button type="submit" className="flex-1">
          Guardar mascota
        </Button>
        <Button type="button" variant="secondary" className="flex-1" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

export function ClientesScreen() {
  const { clientes, mascotas, saldoDe, estadoDe, agregarCliente, agregarMascota } = useAppState();
  const navigate = useNavigate();
  const reduce = useReducedMotion() ?? false;
  const listVariants = reduce ? reducedListItemVariants : listItemVariants;

  const [showClienteForm, setShowClienteForm] = useState(false);
  const [clienteForm, setClienteForm] = useState<ClienteFormState>({ nombre: "" });

  const [showMascotaForm, setShowMascotaForm] = useState(false);
  const [mascotaForm, setMascotaForm] = useState<MascotaFormState>({ clienteId: "", nombre: "" });

  // Inactive clients sink to the bottom; toSorted is stable so order is
  // otherwise preserved within each group.
  const clientesOrdenados = clientes.toSorted((a, b) =>
    a.activo === b.activo ? 0 : a.activo ? -1 : 1,
  );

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
    <div className="mx-auto max-w-[600px] p-4">
      <h1 className="mb-4 text-[22px] font-semibold tracking-tight text-ink">Clientes</h1>

      <section aria-label="Lista de clientes">
        {clientes.length === 0 && (
          <p className="text-sm text-muted">No hay clientes aún. Agrega el primero.</p>
        )}
        <ul className="flex flex-col gap-2">
          {clientesOrdenados.map((cliente, index) => {
            const saldo = saldoDe(cliente.id);
            const estado = estadoDe(cliente.id);
            const enMora = estado === "mora";
            const inactivo = !cliente.activo;
            const mascotasCliente = mascotas.filter((m) => m.clienteId === cliente.id);
            return (
              <motion.li
                key={cliente.id}
                variants={listVariants}
                initial="initial"
                animate="enter"
                {...(reduce ? {} : { transition: { delay: index * listStagger } })}
              >
                <button
                  type="button"
                  onClick={() => void navigate(`/clientes/${cliente.id}`)}
                  aria-label={cliente.nombre}
                  data-activo={cliente.activo}
                  className={`flex w-full items-center justify-between gap-3 rounded-md
                    border border-hairline px-4 py-3 text-left transition-colors
                    hover:bg-surface-soft active:bg-surface-strong ${
                      inactivo ? "bg-surface-soft opacity-70" : "bg-canvas"
                    }`}
                >
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className={`truncate text-[15px] font-medium ${
                          inactivo ? "text-muted" : "text-ink"
                        }`}
                      >
                        {cliente.nombre}
                      </span>
                      {inactivo && (
                        <span
                          className="shrink-0 rounded-full bg-muted/10 px-2 py-0.5 text-[11px]
                            font-semibold uppercase tracking-wide text-muted"
                        >
                          Inactivo
                        </span>
                      )}
                    </span>
                    {mascotasCliente.length > 0 && (
                      <span className="truncate text-[13px] text-muted">
                        {mascotasCliente.map((m) => m.nombre).join(", ")}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-0.5">
                    <span
                      aria-label={`saldo de ${cliente.nombre}`}
                      className={`text-[15px] font-semibold tabular-nums ${
                        enMora ? "text-mora" : "text-ink"
                      }`}
                    >
                      {saldo.toFixed(1)} h
                    </span>
                    <span
                      aria-label={`estado de ${cliente.nombre}`}
                      data-estado={estado}
                      className={`text-xs font-medium ${enMora ? "text-mora" : "text-al-dia"}`}
                    >
                      {enMora ? "mora" : "al día"}
                    </span>
                  </span>
                </button>
              </motion.li>
            );
          })}
        </ul>
      </section>

      <section aria-label="Acciones">
        {!showClienteForm && !showMascotaForm && (
          <div className="mt-4 flex gap-3">
            <Button type="button" variant="secondary" onClick={() => setShowClienteForm(true)}>
              Agregar cliente
            </Button>
            <Button type="button" variant="secondary" onClick={() => setShowMascotaForm(true)}>
              Agregar mascota
            </Button>
          </div>
        )}

        {showClienteForm && (
          <NuevoClienteForm
            form={clienteForm}
            onChange={setClienteForm}
            onSubmit={(e) => void handleGuardarCliente(e)}
            onCancel={() => {
              setClienteForm({ nombre: "" });
              setShowClienteForm(false);
            }}
          />
        )}

        {showMascotaForm && (
          <NuevaMascotaForm
            form={mascotaForm}
            clientes={clientes}
            onChange={setMascotaForm}
            onSubmit={(e) => void handleGuardarMascota(e)}
            onCancel={() => {
              setMascotaForm({ clienteId: "", nombre: "" });
              setShowMascotaForm(false);
            }}
          />
        )}
      </section>
    </div>
  );
}
