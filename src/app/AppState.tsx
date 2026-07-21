import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useReducer,
} from "react";
import type { Cliente, EstadoCuenta, Mascota, Movimiento, Operacion } from "@/domain/types";
import { saldoCliente, estadoCuenta } from "@/domain/saldo";
import { tienePaseoActivo } from "@/domain/paseos";
import { consumoPaseo } from "@/domain/saldo";
import { mesDe } from "@/domain/cierre";
import type { LocalStore } from "@/store/localStore";
import type { Outbox } from "@/store/outbox";
import type { Sync } from "@/sync/sync";

// ── Default tope for walk consumption: 60 minutes = 1 hour ────────────────
const DEFAULT_TOPE_HORAS = 1;

// ── State shape ───────────────────────────────────────────────────────────
interface AppStateData {
  clientes: Cliente[];
  mascotas: Mascota[];
  movimientosMes: Movimiento[];
}

// ── Action types ──────────────────────────────────────────────────────────
type Action =
  | { type: "LOAD"; data: AppStateData }
  | { type: "ADD_CLIENTE"; cliente: Cliente }
  | { type: "UPDATE_CLIENTE"; cliente: Cliente }
  | { type: "ADD_MASCOTA"; mascota: Mascota }
  | { type: "UPDATE_MASCOTA"; mascota: Mascota }
  | { type: "ADD_MOVIMIENTO"; movimiento: Movimiento }
  | { type: "UPDATE_MOVIMIENTO"; movimiento: Movimiento };

function reducer(state: AppStateData, action: Action): AppStateData {
  switch (action.type) {
    case "LOAD":
      return action.data;
    case "ADD_CLIENTE":
      return { ...state, clientes: [...state.clientes, action.cliente] };
    case "UPDATE_CLIENTE":
      return {
        ...state,
        clientes: state.clientes.map((c) =>
          c.id === action.cliente.id ? action.cliente : c,
        ),
      };
    case "ADD_MASCOTA":
      return { ...state, mascotas: [...state.mascotas, action.mascota] };
    case "UPDATE_MASCOTA":
      return {
        ...state,
        mascotas: state.mascotas.map((m) =>
          m.id === action.mascota.id ? action.mascota : m,
        ),
      };
    case "ADD_MOVIMIENTO":
      return {
        ...state,
        movimientosMes: [...state.movimientosMes, action.movimiento],
      };
    case "UPDATE_MOVIMIENTO":
      return {
        ...state,
        movimientosMes: state.movimientosMes.map((m) =>
          m.id === action.movimiento.id ? action.movimiento : m,
        ),
      };
  }
}

const INITIAL_STATE: AppStateData = {
  clientes: [],
  mascotas: [],
  movimientosMes: [],
};

// ── Context value type ────────────────────────────────────────────────────
export interface AppStateContextValue extends AppStateData {
  saldoDe(clienteId: string): number;
  estadoDe(clienteId: string): EstadoCuenta;
  agregarCliente(datos: Omit<Cliente, "id" | "creadoEn">): Promise<void>;
  editarCliente(cliente: Cliente): Promise<void>;
  agregarMascota(datos: Omit<Mascota, "id" | "creadoEn">): Promise<void>;
  editarMascota(mascota: Mascota): Promise<void>;
  agregarHoras(clienteId: string, horas: number, nota?: string): Promise<void>;
  iniciarPaseo(mascotaId: string): Promise<void>;
  terminarPaseo(movId: string, consumidoEditable?: number): Promise<void>;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

// ── Provider deps ─────────────────────────────────────────────────────────
export interface AppStateProviderProps {
  store: LocalStore;
  outbox: Outbox;
  sync: Sync;
  now?: () => Date;
  newId?: () => string;
  dispositivo?: string;
  topeHoras?: number;
  children: React.ReactNode;
}

export function AppStateProvider({
  store,
  outbox,
  sync,
  now = () => new Date(),
  newId = () => crypto.randomUUID(),
  dispositivo = "default",
  topeHoras = DEFAULT_TOPE_HORAS,
  children,
}: AppStateProviderProps) {
  const [state, dispatch] = useReducer(reducer, INITIAL_STATE);

  // ── Load initial data and run refresh ───────────────────────────────────
  useEffect(() => {
    let cancelled = false;

    async function loadAndRefresh() {
      // Load local data first for instant UI
      const mesActual = mesDe(now().toISOString());
      const [clientes, mascotas, movimientosMes] = await Promise.all([
        store.getClientes(),
        store.getMascotas(),
        store.getMovimientosPorMes(mesActual),
      ]);
      if (!cancelled) {
        dispatch({ type: "LOAD", data: { clientes, mascotas, movimientosMes } });
      }
      // Then refresh from remote
      await sync.refresh();
      // Reload state after refresh to pick up any remote changes
      if (!cancelled) {
        const mesPost = mesDe(now().toISOString());
        const [cls, mas, movs] = await Promise.all([
          store.getClientes(),
          store.getMascotas(),
          store.getMovimientosPorMes(mesPost),
        ]);
        if (!cancelled) {
          dispatch({ type: "LOAD", data: { clientes: cls, mascotas: mas, movimientosMes: movs } });
        }
      }
    }

    void loadAndRefresh();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Refresh on visibility change / focus ─────────────────────────────────
  // IMPORTANT: No setInterval — only event-driven refresh
  useEffect(() => {
    async function handleVisibility() {
      if (document.visibilityState === "visible") {
        await sync.refresh();
        const mes = mesDe(now().toISOString());
        const [cls, mas, movs] = await Promise.all([
          store.getClientes(),
          store.getMascotas(),
          store.getMovimientosPorMes(mes),
        ]);
        dispatch({
          type: "LOAD",
          data: { clientes: cls, mascotas: mas, movimientosMes: movs },
        });
      }
    }

    async function handleFocus() {
      await sync.refresh();
      const mes = mesDe(now().toISOString());
      const [cls, mas, movs] = await Promise.all([
        store.getClientes(),
        store.getMascotas(),
        store.getMovimientosPorMes(mes),
      ]);
      dispatch({
        type: "LOAD",
        data: { clientes: cls, mascotas: mas, movimientosMes: movs },
      });
    }

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleFocus);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Derived values ────────────────────────────────────────────────────────
  const saldoDe = useCallback(
    (clienteId: string): number => {
      const movs = state.movimientosMes.filter((m) => m.clienteId === clienteId);
      return saldoCliente(0, movs);
    },
    [state.movimientosMes],
  );

  const estadoDe = useCallback(
    (clienteId: string): EstadoCuenta => {
      return estadoCuenta(saldoDe(clienteId));
    },
    [saldoDe],
  );

  // ── Actions ───────────────────────────────────────────────────────────────

  const agregarCliente = useCallback(
    async (datos: Omit<Cliente, "id" | "creadoEn">): Promise<void> => {
      const cliente: Cliente = {
        id: newId(),
        creadoEn: now().toISOString(),
        ...datos,
      };
      await store.putCliente(cliente);
      const op: Operacion = { id: newId(), tipo: "crear_cliente", payload: cliente };
      await outbox.enqueue(op);
      dispatch({ type: "ADD_CLIENTE", cliente });
    },
    [store, outbox, newId, now],
  );

  const editarCliente = useCallback(
    async (cliente: Cliente): Promise<void> => {
      await store.putCliente(cliente);
      const op: Operacion = { id: newId(), tipo: "actualizar_cliente", payload: cliente };
      await outbox.enqueue(op);
      dispatch({ type: "UPDATE_CLIENTE", cliente });
    },
    [store, outbox, newId],
  );

  const agregarMascota = useCallback(
    async (datos: Omit<Mascota, "id" | "creadoEn">): Promise<void> => {
      const mascota: Mascota = {
        id: newId(),
        creadoEn: now().toISOString(),
        ...datos,
      };
      await store.putMascota(mascota);
      const op: Operacion = { id: newId(), tipo: "crear_mascota", payload: mascota };
      await outbox.enqueue(op);
      dispatch({ type: "ADD_MASCOTA", mascota });
    },
    [store, outbox, newId, now],
  );

  const editarMascota = useCallback(
    async (mascota: Mascota): Promise<void> => {
      await store.putMascota(mascota);
      const op: Operacion = { id: newId(), tipo: "actualizar_mascota", payload: mascota };
      await outbox.enqueue(op);
      dispatch({ type: "UPDATE_MASCOTA", mascota });
    },
    [store, outbox, newId],
  );

  const agregarHoras = useCallback(
    async (clienteId: string, horas: number, nota?: string): Promise<void> => {
      const movimiento: Movimiento = {
        id: newId(),
        fechaHora: now().toISOString(),
        tipo: "horas_agregadas",
        clienteId,
        horas,
        detalle: nota,
        dispositivo,
      };
      await store.putMovimiento(movimiento);
      const op: Operacion = { id: newId(), tipo: "agregar_movimiento", payload: movimiento };
      await outbox.enqueue(op);
      dispatch({ type: "ADD_MOVIMIENTO", movimiento });
    },
    [store, outbox, newId, now, dispositivo],
  );

  const iniciarPaseo = useCallback(
    async (mascotaId: string): Promise<void> => {
      // Read current state from reducer — use a ref-like approach by reading
      // state directly (the callback captures the latest state via the closure
      // because useCallback has state.movimientosMes in its deps via the check below)
      if (tienePaseoActivo(state.movimientosMes, mascotaId)) {
        throw new Error(`La mascota ${mascotaId} ya tiene un paseo activo.`);
      }

      const ahora = now();
      // We need clienteId — look it up from mascotas in state
      const mascota = state.mascotas.find((m) => m.id === mascotaId);
      if (!mascota) {
        throw new Error(`Mascota ${mascotaId} no encontrada.`);
      }

      const movimiento: Movimiento = {
        id: newId(),
        fechaHora: ahora.toISOString(),
        tipo: "paseo",
        clienteId: mascota.clienteId,
        mascotaId,
        inicio: ahora.toISOString(),
        horas: 0,
        dispositivo,
      };
      await store.putMovimiento(movimiento);
      store.setActiveWalk({
        id: movimiento.id,
        clienteId: mascota.clienteId,
        mascotaId,
        inicio: ahora.toISOString(),
      });
      const op: Operacion = { id: newId(), tipo: "agregar_movimiento", payload: movimiento };
      await outbox.enqueue(op);
      dispatch({ type: "ADD_MOVIMIENTO", movimiento });
    },
    [store, outbox, newId, now, dispositivo, state.movimientosMes, state.mascotas],
  );

  const terminarPaseo = useCallback(
    async (movId: string, consumidoEditable?: number): Promise<void> => {
      const movimiento = state.movimientosMes.find((m) => m.id === movId);
      if (!movimiento) {
        throw new Error(`Movimiento ${movId} no encontrado.`);
      }
      if (movimiento.tipo !== "paseo" || !movimiento.inicio) {
        throw new Error(`Movimiento ${movId} no es un paseo activo.`);
      }

      const finTime = now();
      const horasConsumo =
        consumidoEditable !== undefined
          ? consumidoEditable
          : consumoPaseo(movimiento.inicio, finTime.toISOString(), topeHoras);

      const updated: Movimiento = {
        ...movimiento,
        fin: finTime.toISOString(),
        horas: -horasConsumo,
      };

      await store.putMovimiento(updated);
      store.clearActiveWalk(movId);

      const op: Operacion = { id: newId(), tipo: "actualizar_movimiento", payload: updated };
      await outbox.enqueue(op);
      dispatch({ type: "UPDATE_MOVIMIENTO", movimiento: updated });
    },
    [store, outbox, newId, now, topeHoras, state.movimientosMes],
  );

  const value: AppStateContextValue = {
    ...state,
    saldoDe,
    estadoDe,
    agregarCliente,
    editarCliente,
    agregarMascota,
    editarMascota,
    agregarHoras,
    iniciarPaseo,
    terminarPaseo,
  };

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

// eslint-disable-next-line react/only-export-components -- hook must be co-located with its context
export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error("useAppState must be used within AppStateProvider");
  }
  return ctx;
}
