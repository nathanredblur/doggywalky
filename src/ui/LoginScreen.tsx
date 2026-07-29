import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/ui/components/Button";
import { Logo } from "@/ui/components/Logo";
import { AboutDialog } from "@/ui/components/AboutDialog";

interface LoginScreenProps {
  onSignIn: () => void;
  loading?: boolean;
}

export function LoginScreen({ onSignIn, loading = false }: LoginScreenProps) {
  const [showAbout, setShowAbout] = useState(false);

  return (
    <main className="flex min-h-dvh flex-col bg-canvas">
      {/* Brand band */}
      <div
        className="flex flex-col items-center justify-center gap-4
          bg-gradient-to-b from-primary to-primary-active px-6 pt-20 pb-16 text-center"
      >
        <div
          className="flex h-20 w-20 items-center justify-center rounded-[22px]
            bg-canvas shadow-lg"
        >
          <Logo size={52} className="rounded-[16px]" />
        </div>
        <h1 className="text-[30px] font-bold tracking-tight text-on-primary">DogWalks</h1>
      </div>

      {/* Action */}
      <div className="flex flex-1 flex-col items-center px-6 pt-10">
        <p className="mb-8 max-w-xs text-center text-[15px] text-muted">
          App para paseadores de perros: registra clientes y mascotas, controla paseos y horas,
          y lleva el balance de cada cliente. Tus datos se guardan en tu propio Google Drive.
        </p>
        <Button
          type="button"
          className="w-full max-w-sm"
          onClick={onSignIn}
          loading={loading}
          aria-label="Iniciar sesión con Google"
        >
          Iniciar sesión con Google
        </Button>
      </div>

      {/* Footer */}
      <footer className="flex items-center justify-center gap-2 pt-4 pb-8 text-xs text-muted">
        <span>v{__APP_VERSION__}</span>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={() => setShowAbout(true)}
          className="font-medium text-muted transition-colors hover:text-ink hover:underline"
        >
          Acerca de
        </button>
        <span aria-hidden="true">·</span>
        <Link
          to="/ayuda"
          className="font-medium text-muted transition-colors hover:text-ink hover:underline"
        >
          Ayuda
        </Link>
        <span aria-hidden="true">·</span>
        <Link
          to="/privacidad"
          className="font-medium text-muted transition-colors hover:text-ink hover:underline"
        >
          Privacidad
        </Link>
      </footer>

      <AboutDialog open={showAbout} onClose={() => setShowAbout(false)} />
    </main>
  );
}
