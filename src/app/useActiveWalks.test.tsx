import { renderHook, act, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { LocalStore } from "@/store/localStore";
import { useActiveWalks } from "@/app/useActiveWalks";
import type { Movimiento } from "@/domain/types";

// ── DB counter for isolation ───────────────────────────────────────────────
let dbCounter = 0;
function freshDbName() {
  dbCounter++;
  return `test-active-walks-${dbCounter}`;
}

async function makeStore() {
  const store = new LocalStore(freshDbName());
  await store.open();
  return store;
}

// ── Fixed now helpers ──────────────────────────────────────────────────────
const INICIO_ISO = "2025-06-15T10:00:00.000Z";
const INICIO_DATE = new Date(INICIO_ISO);

afterEach(() => {
  vi.useRealTimers();
  // Clear localStorage between tests — the active walks key is shared across
  // all store instances since they use the same localStorage key.
  localStorage.clear();
});

// ── Tests ──────────────────────────────────────────────────────────────────

describe("useActiveWalks — empty state", () => {
  it("returns empty list when no active walks exist", async () => {
    const store = await makeStore();
    const now = () => INICIO_DATE;
    const { result } = renderHook(() => useActiveWalks({ store, now }));
    expect(result.current).toEqual([]);
  });
});

describe("useActiveWalks — recovery from store", () => {
  it("shows active walk from localStorage on mount", async () => {
    const store = await makeStore();

    // Seed active walk in localStorage via the store
    store.setActiveWalk({
      id: "w1",
      clienteId: "c1",
      mascotaId: "m1",
      inicio: INICIO_ISO,
    });

    // Also seed the movimiento in IDB so elapsed can be computed
    const mov: Movimiento = {
      id: "w1",
      fechaHora: INICIO_ISO,
      tipo: "paseo",
      clienteId: "c1",
      mascotaId: "m1",
      inicio: INICIO_ISO,
      horas: 0,
    };
    await store.putMovimiento(mov);

    const observedAt = new Date("2025-06-15T10:30:00.000Z"); // 30 min later
    const now = () => observedAt;

    const { result } = renderHook(() => useActiveWalks({ store, now }));

    expect(result.current).toHaveLength(1);
    const walk = result.current[0]!;
    expect(walk.id).toBe("w1");
    expect(walk.mascotaId).toBe("m1");
    // Elapsed should be ~30 minutes = 1800 seconds
    expect(walk.elapsedMs).toBeGreaterThanOrEqual(1_800_000 - 100);
    expect(walk.elapsedMs).toBeLessThanOrEqual(1_800_000 + 100);
  });

  it("recovers walk after remount (simulates reload)", async () => {
    const store = await makeStore();
    store.setActiveWalk({
      id: "w2",
      clienteId: "c2",
      mascotaId: "m2",
      inicio: INICIO_ISO,
    });

    const mov: Movimiento = {
      id: "w2",
      fechaHora: INICIO_ISO,
      tipo: "paseo",
      clienteId: "c2",
      mascotaId: "m2",
      inicio: INICIO_ISO,
      horas: 0,
    };
    await store.putMovimiento(mov);

    const observedAt = new Date("2025-06-15T10:45:00.000Z"); // 45 min later
    const now = () => observedAt;

    // First mount
    const { result: r1, unmount } = renderHook(() => useActiveWalks({ store, now }));
    expect(r1.current).toHaveLength(1);
    unmount();

    // Remount — fresh hook instance, same store
    const { result: r2 } = renderHook(() => useActiveWalks({ store, now }));
    expect(r2.current).toHaveLength(1);
    expect(r2.current[0]?.id).toBe("w2");
    // 45 minutes = 2700 seconds
    expect(r2.current[0]?.elapsedMs).toBeGreaterThanOrEqual(2_700_000 - 100);
  });
});

describe("useActiveWalks — tick / live elapsed", () => {
  it("updates elapsed time on each tick", async () => {
    const store = await makeStore();
    store.setActiveWalk({
      id: "w3",
      clienteId: "c3",
      mascotaId: "m3",
      inicio: INICIO_ISO,
    });

    const mov: Movimiento = {
      id: "w3",
      fechaHora: INICIO_ISO,
      tipo: "paseo",
      clienteId: "c3",
      mascotaId: "m3",
      inicio: INICIO_ISO,
      horas: 0,
    };
    await store.putMovimiento(mov);

    vi.useFakeTimers();

    // Start at T+0ms from inicio
    const startMs = INICIO_DATE.getTime();
    let currentMs = startMs;
    const now = () => new Date(currentMs);

    const { result } = renderHook(() =>
      useActiveWalks({ store, now, tickIntervalMs: 1000 }),
    );

    // Initially 0 elapsed
    expect(result.current[0]?.elapsedMs).toBe(0);

    // Advance fake time by 5 seconds
    currentMs += 5000;
    await act(async () => {
      vi.advanceTimersByTime(5000);
    });

    expect(result.current[0]?.elapsedMs).toBe(5000);

    // Advance another 3 seconds
    currentMs += 3000;
    await act(async () => {
      vi.advanceTimersByTime(3000);
    });

    expect(result.current[0]?.elapsedMs).toBe(8000);
  });

  it("cleans up interval on unmount", async () => {
    const store = await makeStore();
    store.setActiveWalk({
      id: "w4",
      clienteId: "c4",
      mascotaId: "m4",
      inicio: INICIO_ISO,
    });

    vi.useFakeTimers();

    // Track clearInterval calls to verify cleanup
    const clearedIds: ReturnType<typeof setInterval>[] = [];
    const origClear = globalThis.clearInterval.bind(globalThis);
    const clearSpy = vi
      .spyOn(globalThis, "clearInterval")
      .mockImplementation((id) => {
        if (id !== undefined) clearedIds.push(id as ReturnType<typeof setInterval>);
        origClear(id);
      });

    const now = () => INICIO_DATE;

    const { unmount } = renderHook(() =>
      useActiveWalks({ store, now, tickIntervalMs: 1000 }),
    );

    // The tick interval should be running
    const timersBefore = vi.getTimerCount();
    expect(timersBefore).toBeGreaterThan(0);

    unmount();

    // clearInterval must have been called (our interval was cleaned up)
    expect(clearedIds.length).toBeGreaterThan(0);

    clearSpy.mockRestore();
  });
});

describe("useActiveWalks — only active walks (no fin)", () => {
  it("does not include completed paseos", async () => {
    const store = await makeStore();

    // Completed walk in localStorage would have been cleared, but seed an
    // active walk that has a fin in IDB — it should not show as active
    store.setActiveWalk({
      id: "w5",
      clienteId: "c5",
      mascotaId: "m5",
      inicio: INICIO_ISO,
    });

    // Put a completed movimiento (fin set)
    const completedMov: Movimiento = {
      id: "w5",
      fechaHora: INICIO_ISO,
      tipo: "paseo",
      clienteId: "c5",
      mascotaId: "m5",
      inicio: INICIO_ISO,
      fin: "2025-06-15T10:30:00.000Z",
      horas: -0.5,
    };
    await store.putMovimiento(completedMov);

    const finTime = new Date("2025-06-15T10:30:00.000Z");
    const now = () => finTime;
    const { result } = renderHook(() => useActiveWalks({ store, now }));

    // Phase 1 loads w5 from localStorage immediately, phase 2 validates IDB
    // and removes the completed walk. Wait for IDB validation to settle.
    await waitFor(() => {
      expect(result.current.filter((w) => w.id === "w5")).toHaveLength(0);
    });
  });
});
