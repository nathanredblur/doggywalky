import { useRegisterSW } from "virtual:pwa-register/react";
import { Button } from "@/ui/components/Button";

// Bottom banner shown when a newer service worker is waiting. Clicking
// "Actualizar" activates it (SKIP_WAITING) and reloads to the new version.
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;

  return (
    <div role="alert" className="fixed inset-x-0 bottom-0 z-50 flex justify-center p-4">
      <div
        className="flex w-full max-w-md items-center gap-3 rounded-lg border border-hairline
          bg-canvas px-4 py-3 shadow-lg"
      >
        <p className="flex-1 text-sm text-ink">Hay una versión nueva disponible.</p>
        <Button
          type="button"
          className="min-h-9 px-4 text-sm"
          onClick={() => void updateServiceWorker(true)}
        >
          Actualizar
        </Button>
        <button
          type="button"
          aria-label="Descartar"
          onClick={() => setNeedRefresh(false)}
          className="flex h-9 w-9 items-center justify-center rounded-full text-xl leading-none
            text-muted transition-colors hover:bg-surface-soft hover:text-ink"
        >
          ×
        </button>
      </div>
    </div>
  );
}
