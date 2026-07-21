import { Button } from "@/ui/components/Button";

interface LoginScreenProps {
  onSignIn: () => void;
}

export function LoginScreen({ onSignIn }: LoginScreenProps) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-surface-soft px-4 py-6">
      <div
        className="flex w-full max-w-sm flex-col items-center gap-2 rounded-md
          border border-hairline bg-canvas px-8 py-10 text-center"
      >
        <h1 className="text-[28px] font-bold tracking-tight text-ink">DogWalks</h1>
        <p className="mb-6 text-sm text-muted">Registro de paseos y horas</p>

        <Button type="button" className="w-full" onClick={onSignIn}>
          Iniciar sesión con Google
        </Button>
      </div>
    </main>
  );
}
