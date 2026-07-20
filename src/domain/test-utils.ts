import type { Movimiento } from "@/domain/types";

export function mov(
  overrides: Partial<Movimiento> & { tipo: Movimiento["tipo"] },
): Movimiento {
  return {
    id: crypto.randomUUID(),
    fechaHora: "2026-07-01T10:00:00Z",
    clienteId: "c1",
    horas: 0,
    ...overrides,
  };
}
