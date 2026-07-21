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

const STATUS_CLASS: Record<SyncStatus, string> = {
  sincronizado: "bg-surface-strong text-muted",
  pendiente: "bg-surface-soft text-ink",
  sin_conexion: "bg-surface-soft text-muted",
  error: "bg-primary-disabled text-error",
};

export function SyncIndicator({ status, pendingCount }: SyncIndicatorProps) {
  return (
    <span
      role="status"
      aria-live="polite"
      data-sync-status={status}
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[13px]
        font-medium leading-none ${STATUS_CLASS[status]}`}
    >
      {label(status, pendingCount)}
    </span>
  );
}
