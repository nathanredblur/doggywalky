import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
} from "react";
import type {
  Cliente,
  EstadoCuenta,
  Mascota,
  Movimiento,
  Operacion,
  SaldoInicial,
} from "@/domain/types";
import { saldoCliente, estadoCuenta } from "@/domain/saldo";
import { tienePaseoActivo } from "@/domain/paseos";
import { mesDe, saldoInicialVigente } from "@/domain/cierre";
import posthog from "@/lib/posthog";
import type { LocalStore } from "@/store/localStore";
import type { Outbox } from "@/store/outbox";
import type { Sync } from "@/sync/sync";

// ── State shape ───────────────────────────────────────────────────────────
interface AppStateData {
  clientes: Cliente[];
  mascotas: Mascota[];
  saldosIniciales: SaldoInicial[];
  // All movimientos across months. `movimientosMes` is derived from this in the
  // context value. Keeping a single source avoids dual-state sync bugs and lets
  // saldoInicialVigente carry an opening forward through intermediate months.
  todosMovimientos: Movimiento[];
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
        todosMovimientos: [...state.todosMovimientos, action.movimiento],
      };
    case "UPDATE_MOVIMIENTO":
      return {
        ...state,
        todosMovimientos: state.todosMovimientos.map((m) =>
          m.id === action.movimiento.id ? action.movimiento : m,
        ),
      };
  }
}

const INITIAL_STATE: AppStateData = {
  clientes: [],
  mascotas: [],
  saldosIniciales: [],
  todosMovimientos: [],
};

// ── Context value type ────────────────────────────────────────────────────
export interface AppStateContextValue extends Omit<AppStateData, "todosMovimientos"> {
  movimientosMes: Movimiento[];
  saldoDe(clienteId: string): number;
  estadoDe(clienteId: string): EstadoCuenta;
  agregarCliente(datos: Omit<Cliente, "id" | "creadoEn">): Promise<void>;
  editarCliente(cliente: Cliente): Promise<void>;
  agregarMascota(datos: Omit<Mascota, "id" | "creadoEn">): Promise<void>;
  editarMascota(mascota: Mascota): Promise<void>;
  agregarHoras(clienteId: string, horas: number, nota?: string): Promise<void>;
  iniciarPaseo(mascotaId: string): Promise<void>;
  terminarPaseo(movId: string, consumido: number): Promise<void>;
  editarMovimiento(
    movId: string,
    cambios: { horas?: number; detalle?: string },
  ): Promise<void>;
  anularMovimiento(movId: string): Promise<void>;
  reconstruirCache(): Promise<void>;
  sincronizarAhora(): Promise<void>;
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
  children: React.ReactNode;
}

export function AppStateProvider({
  store,
  outbox,
  sync,
  now = () => new Date(),
  newId = () => crypto.randomUUID(),
  dispositivo = "default",
  children,
}: AppStateProviderProps) {
  const [state, dispatch] = useReducer(reducer, INITIAL_STATE);

  // Reload full local state (clientes, mascotas, all movimientos, and saldos
  // iniciales) into the reducer. Shared by mount + visibility/focus.
  const reloadState = useCallback(async (): Promise<void> => {
    const [clientes, mascotas, todosMovimientos, saldosIniciales] = await Promise.all([
      store.getClientes(),
      store.getMascotas(),
      store.getMovimientos(),
      store.getSaldosIniciales(),
    ]);
    dispatch({
      type: "LOAD",
      data: { clientes, mascotas, todosMovimientos, saldosIniciales },
    });
  }, [store]);

  // ── Load initial data and run refresh ───────────────────────────────────
  useEffect(() => {
    let cancelled = false;

    async function loadAndRefresh() {
      // Load local data first for instant UI.
      if (!cancelled) await reloadState();
      // Then refresh from remote and reload to pick up any remote changes.
      await sync.refresh();
      if (!cancelled) await reloadState();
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
        await reloadState();
      }
    }

    async function handleFocus() {
      await sync.refresh();
      await reloadState();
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
  const mesActual = mesDe(now().toISOString());
  const movimientosMes = useMemo(
    () => state.todosMovimientos.filter((m) => mesDe(m.fechaHora) === mesActual),
    [state.todosMovimientos, mesActual],
  );

  const saldoDe = useCallback(
    (clienteId: string): number => {
      const movsMesCliente = movimientosMes.filter((m) => m.clienteId === clienteId);
      // Opening balance for the current month: use the exact Saldos_Iniciales
      // row if present; otherwise carry the latest prior opening forward via
      // saldoInicialVigente over all movimientos (handles skipped months).
      const filaMes = state.saldosIniciales.find(
        (s) => s.mes === mesActual && s.clienteId === clienteId,
      );
      const apertura =
        filaMes !== undefined
          ? filaMes.horasIniciales
          : saldoInicialVigente(
              clienteId,
              state.saldosIniciales,
              state.todosMovimientos,
              mesActual,
            );
      return saldoCliente(apertura, movsMesCliente);
    },
    [movimientosMes, state.saldosIniciales, state.todosMovimientos, mesActual],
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
      posthog.capture("client_created", { active: cliente.activo });
    },
    [store, outbox, newId, now],
  );

  const editarCliente = useCallback(
    async (cliente: Cliente): Promise<void> => {
      await store.putCliente(cliente);
      const op: Operacion = { id: newId(), tipo: "actualizar_cliente", payload: cliente };
      await outbox.enqueue(op);
      dispatch({ type: "UPDATE_CLIENTE", cliente });
      posthog.capture("client_updated", { active: cliente.activo });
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
      posthog.capture("pet_created", { active: mascota.activa });
    },
    [store, outbox, newId, now],
  );

  const editarMascota = useCallback(
    async (mascota: Mascota): Promise<void> => {
      await store.putMascota(mascota);
      const op: Operacion = { id: newId(), tipo: "actualizar_mascota", payload: mascota };
      await outbox.enqueue(op);
      dispatch({ type: "UPDATE_MASCOTA", mascota });
      posthog.capture("pet_updated", { active: mascota.activa });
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
        ...(nota !== undefined && { detalle: nota }),
        dispositivo,
      };
      await store.putMovimiento(movimiento);
      const op: Operacion = { id: newId(), tipo: "agregar_movimiento", payload: movimiento };
      await outbox.enqueue(op);
      dispatch({ type: "ADD_MOVIMIENTO", movimiento });
      posthog.capture("hours_added", { hours: movimiento.horas });
    },
    [store, outbox, newId, now, dispositivo],
  );

  const iniciarPaseo = useCallback(
    async (mascotaId: string): Promise<void> => {
      // Reject when this mascota already has an active (unfinished) paseo.
      if (tienePaseoActivo(state.todosMovimientos, mascotaId)) {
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
      posthog.capture("walk_started");
    },
    [store, outbox, newId, now, dispositivo, state.todosMovimientos, state.mascotas],
  );

  const terminarPaseo = useCallback(
    async (movId: string, consumido: number): Promise<void> => {
      const movimiento = state.todosMovimientos.find((m) => m.id === movId);
      if (!movimiento) {
        throw new Error(`Movimiento ${movId} no encontrado.`);
      }
      if (movimiento.tipo !== "paseo" || !movimiento.inicio) {
        throw new Error(`Movimiento ${movId} no es un paseo activo.`);
      }

      const updated: Movimiento = {
        ...movimiento,
        fin: now().toISOString(),
        horas: -consumido,
      };

      await store.putMovimiento(updated);
      store.clearActiveWalk(movId);

      const op: Operacion = { id: newId(), tipo: "actualizar_movimiento", payload: updated };
      await outbox.enqueue(op);
      dispatch({ type: "UPDATE_MOVIMIENTO", movimiento: updated });
      posthog.capture("walk_completed", { hours_consumed: consumido });
    },
    [store, outbox, newId, now, state.todosMovimientos],
  );

  const editarMovimiento = useCallback(
    async (
      movId: string,
      cambios: { horas?: number; detalle?: string },
    ): Promise<void> => {
      const movimiento = state.todosMovimientos.find((m) => m.id === movId);
      if (!movimiento) {
        throw new Error(`Movimiento ${movId} no encontrado.`);
      }
      const updated: Movimiento = {
        ...movimiento,
        ...(cambios.horas !== undefined && { horas: cambios.horas }),
        ...(cambios.detalle !== undefined && { detalle: cambios.detalle }),
      };
      await store.putMovimiento(updated);
      const op: Operacion = { id: newId(), tipo: "actualizar_movimiento", payload: updated };
      await outbox.enqueue(op);
      dispatch({ type: "UPDATE_MOVIMIENTO", movimiento: updated });
      posthog.capture("movement_updated", { movement_type: movimiento.tipo });
    },
    [store, outbox, newId, state.todosMovimientos],
  );

  const anularMovimiento = useCallback(
    async (movId: string): Promise<void> => {
      const movimiento = state.todosMovimientos.find((m) => m.id === movId);
      if (!movimiento) {
        throw new Error(`Movimiento ${movId} no encontrado.`);
      }
      const updated: Movimiento = { ...movimiento, anulado: true };
      await store.putMovimiento(updated);
      const op: Operacion = { id: newId(), tipo: "actualizar_movimiento", payload: updated };
      await outbox.enqueue(op);
      dispatch({ type: "UPDATE_MOVIMIENTO", movimiento: updated });
      posthog.capture("movement_voided", { movement_type: movimiento.tipo });
    },
    [store, outbox, newId, state.todosMovimientos],
  );

  const reconstruirCache = useCallback(async (): Promise<void> => {
    await sync.rebuildFromSheet();
    await reloadState();
    posthog.capture("cache_rebuilt");
  }, [sync, reloadState]);

  const sincronizarAhora = useCallback(async (): Promise<void> => {
    await sync.pushPending();
    await sync.refresh();
    await reloadState();
    posthog.capture("manual_sync");
  }, [sync, reloadState]);

  const value: AppStateContextValue = {
    clientes: state.clientes,
    mascotas: state.mascotas,
    saldosIniciales: state.saldosIniciales,
    movimientosMes,
    saldoDe,
    estadoDe,
    agregarCliente,
    editarCliente,
    agregarMascota,
    editarMascota,
    agregarHoras,
    iniciarPaseo,
    terminarPaseo,
    editarMovimiento,
    anularMovimiento,
    reconstruirCache,
    sincronizarAhora,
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
