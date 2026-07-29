import { useEffect } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Logo } from "@/ui/components/Logo";

const DEV_URL = "https://nathanredblur.dev/projects/";

interface AboutDialogProps {
  open: boolean;
  onClose: () => void;
}

// Centered "Acerca de" modal shared by the login screen and Ajustes. Shows the
// brand mark, app version, a short description, and a link to the developer.
export function AboutDialog({ open, onClose }: AboutDialogProps) {
  const reduce = useReducedMotion() ?? false;

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-title"
        onClick={(e) => e.stopPropagation()}
        initial={reduce ? false : { opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.18 }}
        className="relative flex w-full max-w-sm flex-col items-center gap-3 rounded-lg
          border border-hairline bg-canvas px-6 py-8 text-center"
      >
        <button
          type="button"
          aria-label="Cerrar"
          onClick={onClose}
          className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center
            rounded-full text-xl leading-none text-muted transition-colors
            hover:bg-surface-soft hover:text-ink"
        >
          ×
        </button>

        <Logo size={56} className="rounded-[16px]" />
        <h2 id="about-title" className="text-xl font-bold tracking-tight text-ink">
          DogWalks
        </h2>
        <p className="text-sm text-muted">Versión {__APP_VERSION__}</p>
        <p className="text-sm text-body">
          App para paseadores de perros: registra clientes, mascotas y paseos, y lleva
          el balance de horas de cada cliente. Tus datos se guardan en tu propio Google
          Drive.
        </p>
        <a
          href={DEV_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm font-medium text-primary hover:underline"
        >
          Desarrollado por Nathan Redblur
        </a>
        <a href="/privacidad" className="text-sm font-medium text-primary hover:underline">
          Política de privacidad
        </a>
      </motion.div>
    </div>
  );
}
