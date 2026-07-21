import { useEffect, useRef, useState } from "react";
import type { LocalStore, ActiveWalk } from "@/store/localStore";
import { esPaseoActivo } from "@/domain/paseos";
import { mesDe } from "@/domain/cierre";

export interface ActiveWalkWithElapsed extends ActiveWalk {
  /** Elapsed milliseconds since `inicio`, recomputed on every tick. */
  elapsedMs: number;
}

export interface UseActiveWalksOptions {
  store: LocalStore;
  now?: () => Date;
  tickIntervalMs?: number;
}

/**
 * Returns the list of currently active walks (paseo with inicio, no fin)
 * with a live `elapsedMs` value recomputed on every tick.
 *
 * Reconstructs active walks from localStorage on mount (recovery).
 * The `tickIntervalMs` parameter controls the update frequency (default 1000ms).
 */
export function useActiveWalks({
  store,
  now = () => new Date(),
  tickIntervalMs = 1000,
}: UseActiveWalksOptions): ActiveWalkWithElapsed[] {
  const [activeWalks, setActiveWalks] = useState<ActiveWalkWithElapsed[]>([]);
  const nowRef = useRef(now);
  nowRef.current = now;

  // ── Compute elapsed for a walk given the current time ────────────────────
  function computeElapsed(walk: ActiveWalk): ActiveWalkWithElapsed {
    const inicioMs = new Date(walk.inicio).getTime();
    const elapsedMs = nowRef.current().getTime() - inicioMs;
    return { ...walk, elapsedMs: Math.max(0, elapsedMs) };
  }

  // ── Recover active walks from localStorage on mount ──────────────────────
  // Phase 1: Load from localStorage synchronously so the UI is instantly
  //          populated (handles the tick-test and recovery scenarios).
  // Phase 2: Validate async against IDB and remove any completed walks.
  useEffect(() => {
    let cancelled = false;

    // Phase 1 — synchronous load from localStorage
    const localWalks = store.getActiveWalks();
    if (localWalks.length > 0) {
      setActiveWalks(localWalks.map(computeElapsed));
    }

    // Phase 2 — async IDB validation (removes stale/completed entries)
    async function validate() {
      if (localWalks.length === 0) return;

      const mes = mesDe(nowRef.current().toISOString());
      const movs = await store.getMovimientosPorMes(mes);
      const movById = new Map(movs.map((m) => [m.id, m]));

      const verified = localWalks.filter((w) => {
        const mov = movById.get(w.id);
        return mov !== undefined && esPaseoActivo(mov);
      });

      if (!cancelled) {
        setActiveWalks(verified.map(computeElapsed));
      }
    }

    void validate();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store]);

  // ── Tick: recompute elapsed every tickIntervalMs ─────────────────────────
  useEffect(() => {
    const id = setInterval(() => {
      setActiveWalks((prev) =>
        prev.length === 0 ? prev : prev.map((w) => computeElapsed(w)),
      );
    }, tickIntervalMs);

    return () => {
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tickIntervalMs]);

  return activeWalks;
}
