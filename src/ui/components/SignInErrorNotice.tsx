import { Link } from "react-router-dom";
import { Button } from "@/ui/components/Button";
import type { SignInErrorCode } from "@/google/errors";

// Drive "Storage" view — lists files by size so the user can free space.
const DRIVE_STORAGE_URL = "https://drive.google.com/drive/quota";

export interface SignInError {
  code: SignInErrorCode;
  // Raw error text, shown only for the generic case as a collapsible detail.
  message?: string;
}

interface SignInErrorNoticeProps {
  error: SignInError;
  onRetry: () => void;
  // Clears the session and forces Google's account chooser. Offered for every
  // non-quota code, since a wrong or read-only account is a common root cause.
  onSwitchAccount: () => void;
}

interface Copy {
  title: string;
  titleClass: string;
  body: string;
}

const COPY: Record<SignInErrorCode, Copy> = {
  quota: {
    title: "No hay espacio en tu Google Drive",
    titleClass: "text-ink",
    body:
      "DogWalks necesita crear una carpeta y una hoja de cálculo en tu Drive, pero está lleno. " +
      "Libera espacio y vuelve a intentar.",
  },
  permission: {
    title: "No tienes permiso para editar la hoja de cálculo",
    titleClass: "text-error",
    body:
      "Iniciaste sesión con una cuenta que puede ver tus datos pero no editarlos, o que no es " +
      "la dueña de la hoja de cálculo de DogWalks. Prueba con otra cuenta o pide acceso de editor.",
  },
  network: {
    title: "Sin conexión con Google",
    titleClass: "text-ink",
    body: "No pudimos conectar con Google. Revisa tu conexión a internet y vuelve a intentar.",
  },
  popup: {
    title: "Se bloqueó la ventana de Google",
    titleClass: "text-ink",
    body:
      "Tu navegador bloqueó o cerró la ventana de inicio de sesión. Permite las ventanas " +
      "emergentes para este sitio y vuelve a intentar.",
  },
  generic: {
    title: "No se pudo iniciar sesión",
    titleClass: "text-error",
    body: "Ocurrió un error al iniciar sesión. Vuelve a intentar en unos segundos.",
  },
};

// Fixed, always-visible notice shown over the login screen when sign-in or the
// first-run Drive setup fails. Copy and recovery actions are keyed off the
// classified error code; every variant links to the matching /ayuda section.
export function SignInErrorNotice({ error, onRetry, onSwitchAccount }: SignInErrorNoticeProps) {
  const copy = COPY[error.code];

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-6">
      <div
        role="alert"
        className="w-full max-w-sm rounded-lg border border-hairline bg-canvas p-4 shadow-lg"
      >
        <h2 className={`text-[15px] font-semibold ${copy.titleClass}`}>{copy.title}</h2>
        <p className="mt-1 text-sm text-body">{copy.body}</p>

        {error.code === "generic" && error.message !== undefined && (
          <details className="mt-2">
            <summary className="cursor-pointer text-xs text-muted">Detalle técnico</summary>
            <p className="mt-1 text-xs break-words text-muted">{error.message}</p>
          </details>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          {error.code === "quota" && (
            <a
              href={DRIVE_STORAGE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary flex-1 text-center"
            >
              Ir a Google Drive
            </a>
          )}
          <Button type="button" variant="secondary" className="flex-1" onClick={onRetry}>
            Reintentar
          </Button>
          {error.code !== "quota" && (
            <Button
              type="button"
              variant="secondary"
              className="flex-1"
              onClick={onSwitchAccount}
            >
              Usar otra cuenta
            </Button>
          )}
        </div>

        <Link
          to={`/ayuda#${error.code}`}
          className="mt-3 inline-block text-sm font-medium text-primary hover:underline"
        >
          Ver más ayuda
        </Link>
      </div>
    </div>
  );
}
