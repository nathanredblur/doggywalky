export type SyncStatus = "sincronizado" | "pendiente" | "sin_conexion" | "error";

interface SyncIndicatorProps {
  status: SyncStatus;
  pendingCount?: number;
}

function label(status: SyncStatus, pendingCount?: number): string {
  switch (status) {
    case "sincronizado":
      return "Sincronizado";
    case "pendiente":
      if (pendingCount === undefined) return "Pendiente";
      return pendingCount === 1 ? "1 pendiente" : `${pendingCount} pendientes`;
    case "sin_conexion":
      return "Sin conexión";
    case "error":
      return "Error de sincronización";
  }
}

export function SyncIndicator({ status, pendingCount }: SyncIndicatorProps) {
  return (
    <span
      role="status"
      aria-live="polite"
      data-sync-status={status}
      className={`sync-indicator sync-indicator--${status}`}
    >
      {label(status, pendingCount)}
    </span>
  );
}
