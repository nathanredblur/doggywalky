import { Link } from "react-router-dom";
import { Logo } from "@/ui/components/Logo";

const DEV_URL = "https://nathanredblur.dev/projects/";

// Effective date of this policy. Bump when the text changes materially.
const VIGENCIA = "22 de julio de 2026";

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold tracking-tight text-ink">{titulo}</h2>
      <div className="flex flex-col gap-2 text-[15px] leading-relaxed text-body">{children}</div>
    </section>
  );
}

// Public route — does NOT require auth or AppState. Linked from the login screen
// and used as the privacy policy URL for the Google OAuth consent screen.
export function PrivacidadScreen() {
  return (
    <main className="min-h-dvh bg-surface-soft px-4 py-10">
      <div className="mx-auto flex max-w-2xl flex-col gap-8">
        <header className="flex flex-col items-center gap-3 text-center">
          <Logo size={48} className="rounded-[14px]" />
          <h1 className="text-[26px] font-bold tracking-tight text-ink">
            Política de privacidad
          </h1>
          <p className="text-sm text-muted">DogWalks · Vigente desde el {VIGENCIA}</p>
        </header>

        <div className="flex flex-col gap-7 rounded-md border border-hairline bg-canvas px-6 py-7">
          <Seccion titulo="Qué es DogWalks">
            <p>
              DogWalks es una aplicación para paseadores de perros que permite
              registrar clientes, mascotas y paseos, y llevar el balance de horas de cada
              cliente. La aplicación funciona en tu dispositivo y guarda tus datos en tu
              propia cuenta de Google Drive. No hay un servidor propio que almacene tu
              información.
            </p>
          </Seccion>

          <Seccion titulo="Datos que utilizamos">
            <p>Para funcionar, la aplicación accede a lo siguiente cuando inicias sesión con Google:</p>
            <ul className="flex list-disc flex-col gap-1.5 pl-5">
              <li>
                <strong className="font-semibold text-ink">Perfil básico de tu cuenta de Google</strong>{" "}
                (nombre y dirección de correo), únicamente para autenticarte e iniciar sesión.
              </li>
              <li>
                <strong className="font-semibold text-ink">Google Drive, con alcance limitado</strong>{" "}
                (permiso <code className="rounded bg-surface-soft px-1 py-0.5 text-[13px]">drive.file</code>).
                La aplicación solo puede ver y modificar los archivos que ella misma crea. No
                tiene acceso al resto de tu Drive.
              </li>
              <li>
                <strong className="font-semibold text-ink">Datos que tú ingresas</strong>: nombres,
                teléfonos y notas de tus clientes, datos de sus mascotas y los registros de paseos
                y horas.
              </li>
            </ul>
          </Seccion>

          <Seccion titulo="Cómo usamos y almacenamos los datos">
            <p>
              Los datos que ingresas se guardan en una carpeta llamada «DogWalks» dentro de tu
              propia cuenta de Google Drive (en hojas de cálculo) y en el almacenamiento local de
              tu dispositivo, para que la aplicación funcione sin conexión. Usamos estos datos
              exclusivamente para brindarte las funciones de la aplicación.
            </p>
            <p>
              No vendemos tus datos, no los compartimos con terceros y no los usamos con fines
              publicitarios ni de análisis. La información no se transfiere a ningún servidor
              nuestro.
            </p>
          </Seccion>

          <Seccion titulo="Enlaces públicos que tú generas">
            <p>
              La aplicación te permite generar un enlace para compartir el estado de cuenta de un
              cliente. Al hacerlo, se crea un archivo de solo lectura en tu Google Drive accesible
              por cualquier persona que tenga el enlace. Solo se comparte lo que decides compartir,
              y puedes revocar el acceso eliminando ese archivo desde tu Google Drive.
            </p>
          </Seccion>

          <Seccion titulo="Uso limitado de los datos de Google (Limited Use)">
            <p>
              El uso que la aplicación hace de la información recibida de las APIs de Google se
              ajusta a la{" "}
              <a
                href="https://developers.google.com/terms/api-services-user-data-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-primary hover:underline"
              >
                Política de datos de usuario de los servicios de API de Google
              </a>
              , incluidos sus requisitos de Uso Limitado (Limited Use).
            </p>
          </Seccion>

          <Seccion titulo="Cómo eliminar tus datos">
            <p>Como los datos viven en tu propia cuenta, tú tienes el control total:</p>
            <ul className="flex list-disc flex-col gap-1.5 pl-5">
              <li>Cierra sesión en la aplicación para borrar la copia local de tu dispositivo.</li>
              <li>
                Elimina la carpeta «DogWalks» y los archivos compartidos desde tu Google Drive para
                borrar tus datos por completo.
              </li>
              <li>
                Revoca el acceso de la aplicación en{" "}
                <a
                  href="https://myaccount.google.com/permissions"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-primary hover:underline"
                >
                  la configuración de seguridad de tu cuenta de Google
                </a>
                .
              </li>
            </ul>
          </Seccion>

          <Seccion titulo="Cambios en esta política">
            <p>
              Si actualizamos esta política, publicaremos la nueva versión en esta misma página y
              cambiaremos la fecha de vigencia indicada arriba.
            </p>
          </Seccion>

          <Seccion titulo="Contacto">
            <p>
              Si tienes preguntas sobre esta política o sobre tus datos, puedes contactar al
              desarrollador en{" "}
              <a
                href={DEV_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-primary hover:underline"
              >
                nathanredblur.dev
              </a>
              .
            </p>
          </Seccion>
        </div>

        <div className="flex justify-center pb-4">
          <Link to="/" className="text-sm font-medium text-primary hover:underline">
            Volver al inicio
          </Link>
        </div>
      </div>
    </main>
  );
}
