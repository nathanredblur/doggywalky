# DogWalks Tracker

App para paseadores de perros: registra paseos, clientes y cobros. Sincroniza con Google Sheets para respaldo y vista compartida.

## Comandos de desarrollo

| Comando | Descripción |
|---------|-------------|
| `pnpm dev` | Servidor de desarrollo en `http://localhost:5173` |
| `pnpm build` | Compila TypeScript y genera `dist/` para producción |
| `pnpm preview` | Sirve `dist/` localmente para revisar la build |
| `pnpm test` | Ejecuta los tests (270 tests, Vitest) |
| `pnpm typecheck` | Verifica tipos sin emitir archivos |
| `pnpm lint` | Lint con oxlint |
| `pnpm cloudflare:preview` | Levanta Cloudflare Workers localmente con wrangler dev |
| `pnpm cloudflare:deploy` | Build + deploy a Cloudflare Workers (paso manual del mantenedor) |

## Variables de entorno

Copia `.env.example` a `.env` (o crea `.env` manualmente):

```env
VITE_GOOGLE_CLIENT_ID=tu-client-id.apps.googleusercontent.com
VITE_GOOGLE_API_KEY=tu-api-key
```

- `VITE_GOOGLE_CLIENT_ID`: OAuth para que la paseadora inicie sesión (ver §3).
- `VITE_GOOGLE_API_KEY`: API key de Drive para que el **link público del cliente**
  (`/cliente/:fileId`) pueda leer el snapshot sin sesión (ver §5). Sin ella, el link
  falla con *"The request is missing a valid API key."*

El archivo `.env` está en `.gitignore` — nunca subas credenciales al repositorio.

## Configuración de Google

La app usa Google Sheets como backend y Google Identity Services para autenticación OAuth.

### 1. Crear un proyecto en Google Cloud Console

1. Ve a [console.cloud.google.com](https://console.cloud.google.com)
2. Crea un proyecto nuevo (ej: "dogwalks-tracker")

### 2. Habilitar las APIs necesarias

En el proyecto, ve a **APIs y servicios → Biblioteca** y habilita:

- **Google Sheets API**
- **Google Drive API**

### 3. Crear un OAuth 2.0 Client ID

1. Ve a **APIs y servicios → Credenciales**
2. Haz clic en **Crear credenciales → ID de cliente OAuth 2.0**
3. Tipo de aplicación: **Aplicación web**
4. Agrega los orígenes de JavaScript autorizados:
   - `http://localhost:5173` (desarrollo local)
   - `https://tu-dominio.pages.dev` (dominio de Cloudflare — agregar cuando esté disponible)
5. Los URIs de redireccionamiento autorizados se pueden dejar vacíos (la app usa el flujo de token implícito con GIS)

### 3b. Autorizar a los usuarios de prueba (pantalla de consentimiento)

Mientras la app esté en estado de publicación **"Testing"**, Google solo permite iniciar
sesión a las cuentas agregadas como usuarios de prueba. Si no, aparece el error
*"has not completed the Google verification process… can only be accessed by
developer-approved testers"*.

1. Ve a **APIs y servicios → Pantalla de consentimiento de OAuth**
2. En **Usuarios de prueba (Test users)** → **+ Add users**
3. Agrega el correo de Google de la paseadora (y el tuyo para probar) → **Guardar**

> El scope usado (`drive.file`) es acotado; para uso personal/beta basta con dejar la app
> en "Testing" y agregar a los testers. Alternativamente puede publicarse "En producción".

### 4. Configurar la variable de entorno

Copia el **ID de cliente** (termina en `.apps.googleusercontent.com`) y crea `.env`:

```env
VITE_GOOGLE_CLIENT_ID=12345678-abcdefg.apps.googleusercontent.com
```

### 5. Crear una API key para el link público del cliente

El link público del cliente (`/cliente/:fileId`) lee el snapshot desde Google Drive
**sin sesión**, y Drive exige una API key para descargar archivos públicos. Sin ella el
link falla con *"The request is missing a valid API key."*

1. Ve a **APIs y servicios → Credenciales → Crear credenciales → Clave de API**
2. Restringe la clave (recomendado):
   - **Restricciones de aplicación → Sitios web (HTTP referrers)**: agrega
     `http://localhost:5173/*` y `https://tu-dominio.pages.dev/*`
   - **Restricciones de API**: limita a **Google Drive API**
3. Copia la clave a `.env`:

```env
VITE_GOOGLE_API_KEY=AIza...
```

> La clave viaja en el bundle del cliente (es inevitable para una PWA sin backend); por
> eso se restringe por referrer y a la Drive API. Solo lee archivos marcados como públicos
> por la propia app (`anyone: reader`).

### Alcance (scope) utilizado

La app solicita únicamente `https://www.googleapis.com/auth/drive.file` — acceso solo a los archivos que ella misma crea. No tiene acceso a ningún otro archivo del Drive del usuario.

## Deploy a Cloudflare Workers

El deploy es un paso manual que ejecuta el mantenedor:

```bash
pnpm cloudflare:deploy
```

Requiere estar autenticado con `wrangler login` previamente. La configuración del proyecto está en `wrangler.jsonc`.

## Íconos (placeholder)

Los íconos en `public/icon-*.png` son placeholders de color sólido. Reemplazarlos con branding real antes del lanzamiento.
