import { useState, useEffect, useRef } from "react";
import { useAppState } from "@/app/AppState";
import { consumoPaseo } from "@/domain/saldo";
import { esPaseoActivo } from "@/domain/paseos";
import "./PaseosScreen.css";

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
  suggestedHoras: number;
}

function formatElapsed(ms: number): string {
  const totalSecs = Math.floor(ms / 1000);
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function PaseosScreen({ now = () => new Date() }: PaseosScreenProps) {
  const {
    clientes,
    mascotas,
    movimientosMes,
    iniciarPaseo,
    terminarPaseo,
    topeHoras,
  } = useAppState();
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
    const suggestedHoras = consumoPaseo(inicio, nowDate.toISOString(), topeHoras);
    setEditedHoras(String(Math.round(suggestedHoras * 100) / 100));
    setModal({ movId, inicio, mascotaNombre, suggestedHoras });
  }

  async function handleConfirmTerminar() {
    if (!modal) return;
    const horasValue = parseFloat(editedHoras);
    const consumed = isNaN(horasValue) ? modal.suggestedHoras : horasValue;
    await terminarPaseo(modal.movId, consumed);
    setModal(null);
  }

  function handleCancelTerminar() {
    setModal(null);
  }

  // Group active mascotas by cliente
  const activeMascotas = mascotas.filter((m) => m.activa);
  const mascotasByCliente = new Map<string, typeof activeMascotas>();
  for (const m of activeMascotas) {
    const arr = mascotasByCliente.get(m.clienteId) ?? [];
    arr.push(m);
    mascotasByCliente.set(m.clienteId, arr);
  }

  return (
    <div className="paseos-screen">
      {activeMovs.length > 0 && (
        <section className="paseos-screen__active" aria-label="Paseos activos">
          <h2 className="paseos-screen__section-title">En paseo ahora</h2>
          <ul className="paseos-screen__active-list" role="list">
            {activeMovs.map((mov) => {
              const mascota = mascotas.find((m) => m.id === mov.mascotaId);
              const nombre = mascota?.nombre ?? (mov.mascotaId ?? mov.id);
              const inicio = mov.inicio ?? mov.fechaHora;
              const elapsedMs = Math.max(
                0,
                nowRef.current().getTime() - new Date(inicio).getTime(),
              );
              return (
                <li key={mov.id} className="paseos-screen__active-item">
                  <div className="paseos-screen__active-info">
                    <span className="paseos-screen__dog-name">{nombre}</span>
                    <time
                      className="paseos-screen__timer"
                      dateTime={new Date(elapsedMs).toISOString()}
                    >
                      {formatElapsed(elapsedMs)}
                    </time>
                  </div>
                  <button
                    type="button"
                    className="paseos-screen__btn paseos-screen__btn--terminar"
                    onClick={() => handleOpenTerminar(mov.id, inicio, nombre)}
                  >
                    Terminar
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {startError && (
        <p role="alert" className="paseos-screen__error">{startError}</p>
      )}

      {clientes.length > 0 && (
        <section className="paseos-screen__dogs" aria-label="Mascotas">
          {clientes.map((cliente) => {
            const dogs = mascotasByCliente.get(cliente.id) ?? [];
            if (dogs.length === 0) return null;
            return (
              <div key={cliente.id} className="paseos-screen__client-group">
                <h3 className="paseos-screen__client-name">{cliente.nombre}</h3>
                <ul role="list" className="paseos-screen__dog-list">
                  {dogs.map((mascota) => {
                    const isWalking = activeWalkMascotaIds.has(mascota.id);
                    return (
                      <li key={mascota.id} className="paseos-screen__dog-item">
                        <div className="paseos-screen__dog-info">
                          <span className="paseos-screen__dog-name">{mascota.nombre}</span>
                          {mascota.notas && (
                            <span className="paseos-screen__dog-notas">{mascota.notas}</span>
                          )}
                        </div>
                        <button
                          type="button"
                          className="paseos-screen__btn paseos-screen__btn--iniciar"
                          onClick={() => void handleIniciar(mascota.id)}
                          disabled={isWalking}
                          aria-label={`Iniciar ${mascota.nombre}`}
                        >
                          Iniciar
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </section>
      )}

      {modal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Terminar paseo de ${modal.mascotaNombre}`}
          className="paseos-screen__modal-overlay"
        >
          <div className="paseos-screen__modal">
            <h2 className="paseos-screen__modal-title">
              Terminar paseo de {modal.mascotaNombre}
            </h2>
            <label className="paseos-screen__modal-label" htmlFor="consumo-horas">
              Horas consumidas
            </label>
            <input
              id="consumo-horas"
              type="number"
              min="0"
              step="0.25"
              value={editedHoras}
              onChange={(e) => setEditedHoras(e.target.value)}
              className="paseos-screen__modal-input"
            />
            <div className="paseos-screen__modal-actions">
              <button
                type="button"
                className="paseos-screen__btn paseos-screen__btn--secondary"
                onClick={handleCancelTerminar}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="paseos-screen__btn paseos-screen__btn--primary"
                onClick={() => void handleConfirmTerminar()}
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
