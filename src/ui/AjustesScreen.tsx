import { useState, useEffect } from "react";

export const TOPE_STORAGE_KEY = "dogwalks:topeMinutos";
const DEFAULT_TOPE_MINUTOS = 60;

interface AjustesScreenProps {
  onSignOut: () => void;
}

export function AjustesScreen({ onSignOut }: AjustesScreenProps) {
  const [topeStr, setTopeStr] = useState<string>(() => {
    const stored = localStorage.getItem(TOPE_STORAGE_KEY);
    if (stored !== null) {
      const parsed = parseInt(stored, 10);
      if (!isNaN(parsed) && parsed > 0) return stored;
    }
    return String(DEFAULT_TOPE_MINUTOS);
  });

  useEffect(() => {
    const val = parseInt(topeStr, 10);
    if (!isNaN(val) && val > 0) {
      localStorage.setItem(TOPE_STORAGE_KEY, String(val));
    }
  }, [topeStr]);

  function handleTopeChange(e: React.ChangeEvent<HTMLInputElement>) {
    setTopeStr(e.target.value);
  }


  return (
    <main>
      <h1>Ajustes</h1>

      <section aria-label="Configuración de paseo">
        <h2>Paseo</h2>
        <div>
          <label htmlFor="tope-minutos">Tope de paseo (minutos)</label>
          <input
            id="tope-minutos"
            type="text"
            inputMode="numeric"
            value={topeStr}
            onChange={handleTopeChange}
          />
        </div>
        <p style={{ fontSize: "0.85rem", color: "#666" }}>
          Máximo de minutos que se cobra por paseo (por defecto: 60).
        </p>
      </section>

      <section aria-label="Sincronización">
        <h2>Sincronización</h2>
        <p>Estado de sincronización: conectado</p>
      </section>

      <section aria-label="Cuenta">
        <h2>Cuenta</h2>
        <button type="button" onClick={onSignOut}>
          Cerrar sesión
        </button>
      </section>
    </main>
  );
}
