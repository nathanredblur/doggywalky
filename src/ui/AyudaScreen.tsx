import { Link } from "react-router-dom";
import { Logo } from "@/ui/components/Logo";
import type { SignInErrorCode } from "@/google/errors";

interface Tema {
  id: SignInErrorCode;
  titulo: string;
  cuerpo: React.ReactNode;
}

// Common sign-in / setup errors and how to resolve them. Each `id` matches a
// SignInErrorCode so SignInErrorNotice can deep-link to the right section via
// /ayuda#<code>.
const TEMAS: Tema[] = [
  {
    id: "permission",
    titulo: "No tienes permiso para editar la hoja de cálculo",
    cuerpo: (
      <>
        <p>
          DogWalks guarda tus datos en una hoja de cálculo dentro de tu Google Drive. Este
          error aparece cuando iniciaste sesión con una cuenta de Google que <strong>no es
          la dueña</strong> de esa hoja de cálculo, o que la tiene compartida solo con permiso de
          lectura.
        </p>
        <p>Cómo resolverlo:</p>
        <ul className="list-disc pl-5">
          <li>
            Toca <strong>“Usar otra cuenta”</strong> en el mensaje de error e inicia sesión
            con la cuenta de Google donde están tus datos de DogWalks.
          </li>
          <li>
            Si compartes los datos con otra persona, esa persona (dueña de la hoja de cálculo) debe
            darte acceso de <strong>Editor</strong> a la hoja de cálculo y a la carpeta “DogWalks”.
          </li>
          <li>
            Si quieres empezar de cero con tu propia cuenta, inicia sesión con ella: la app
            creará tu propio espacio automáticamente.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "network",
    titulo: "Sin conexión con Google",
    cuerpo: (
      <p>
        No pudimos conectar con los servidores de Google. Revisa tu conexión a internet,
        desactiva cualquier bloqueador que impida el acceso a <code>google.com</code> y vuelve
        a intentar. Si estás en una red corporativa o pública, puede estar bloqueando el
        inicio de sesión.
      </p>
    ),
  },
  {
    id: "popup",
    titulo: "Se bloqueó la ventana de Google",
    cuerpo: (
      <p>
        Tu navegador bloqueó o cerró la ventana emergente de inicio de sesión. Habilita las
        ventanas emergentes para este sitio (suele aparecer un ícono en la barra de
        direcciones) y vuelve a intentar. Cerrar la ventana de Google antes de terminar
        también produce este error.
      </p>
    ),
  },
  {
    id: "quota",
    titulo: "No hay espacio en tu Google Drive",
    cuerpo: (
      <p>
        DogWalks necesita crear una carpeta y una hoja de cálculo en tu Drive, pero tu
        almacenamiento está lleno. Libera espacio desde{" "}
        <a
          href="https://drive.google.com/drive/quota"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-primary hover:underline"
        >
          Google Drive
        </a>{" "}
        y vuelve a intentar.
      </p>
    ),
  },
  {
    id: "generic",
    titulo: "Otro error al iniciar sesión",
    cuerpo: (
      <p>
        Si el problema no encaja con los casos anteriores, vuelve a intentar en unos segundos.
        Si persiste, cierra sesión y prueba con “Usar otra cuenta”. El detalle técnico del
        error aparece plegado en el mensaje para poder reportarlo.
      </p>
    ),
  },
];

function Seccion({ id, titulo, children }: { id: string; titulo: string; children: React.ReactNode }) {
  return (
    <section id={id} className="flex scroll-mt-6 flex-col gap-2">
      <h2 className="text-lg font-semibold tracking-tight text-ink">{titulo}</h2>
      <div className="flex flex-col gap-2 text-[15px] leading-relaxed text-body">{children}</div>
    </section>
  );
}

// Public route — does NOT require auth or AppState. Reachable from the login
// footer, the sign-in error notice (deep-linked by code) and Ajustes.
export function AyudaScreen() {
  return (
    <main className="min-h-dvh bg-surface-soft px-4 py-10">
      <div className="mx-auto flex max-w-2xl flex-col gap-8">
        <header className="flex flex-col items-center gap-3 text-center">
          <Logo size={48} className="rounded-[14px]" />
          <h1 className="text-[26px] font-bold tracking-tight text-ink">Ayuda</h1>
          <p className="text-sm text-muted">DogWalks · Errores comunes y cómo resolverlos</p>
        </header>

        <div className="flex flex-col gap-7 rounded-md border border-hairline bg-canvas px-6 py-7">
          {TEMAS.map((tema) => (
            <Seccion key={tema.id} id={tema.id} titulo={tema.titulo}>
              {tema.cuerpo}
            </Seccion>
          ))}
        </div>

        <footer className="flex items-center justify-center gap-2 text-sm text-muted">
          <Link to="/" className="font-medium text-primary hover:underline">
            Volver al inicio
          </Link>
          <span aria-hidden="true">·</span>
          <Link to="/privacidad" className="font-medium text-primary hover:underline">
            Privacidad
          </Link>
        </footer>
      </div>
    </main>
  );
}
