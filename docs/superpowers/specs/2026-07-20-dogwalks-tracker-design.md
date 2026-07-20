# Diseño — App de registro de horas de paseo de perros

**Fecha:** 2026-07-20
**Estado:** Aprobado para planificación

## 1. Propósito

Aplicación para que una paseadora de perros lleve el registro de las horas de paseo
que consume cada cliente. Cada cliente compra paquetes de horas y esas horas se
consumen al pasear a sus perros. La app debe permitir operar en la calle (móvil),
ser resiliente a cortes de internet, y darle a cada cliente un link para consultar
su estado de cuenta sin necesidad de crear una cuenta.

## 2. Alcance y decisiones tomadas

- **Un solo perfil de paseadora por instalación.** La app no tiene lógica multiusuario.
  Se distribuye a varias paseadoras, pero cada una usa **su propia cuenta de Google** y
  sus datos quedan aislados en su propio Google Drive/Sheets. El desarrollador nunca
  almacena ni ve datos de nadie.
- **Sin backend propio.** SPA estática hosteable gratis (Netlify/Vercel/GitHub Pages)
  que habla directo con las APIs de Google desde el navegador.
- **Login con Google obligatorio** al inicio. Scope `drive.file`: la app solo accede a
  los archivos que ella misma crea.
- **Persistencia:** Google Sheets como bitácora + tablas de estado; caché local en
  IndexedDB para operar offline y pintar rápido; cola de salida (outbox) para eventos
  pendientes; `localStorage` para paseos activos.
- **Organización en Drive:** todos los archivos de la app (spreadsheet anual y snapshots
  públicos) viven en una **carpeta dedicada** en el Drive del paseador (ej. `DogWalks`),
  creada por la app en el primer uso, para agrupar todo fácilmente.
- **Un spreadsheet por año.** Al detectar un año nuevo se crea un spreadsheet nuevo
  copiando `Clientes` y `Mascotas` del año anterior y el **saldo actual** de cada cliente
  como `Saldos_Iniciales` — el mismo mecanismo de arrastre que se usa mes a mes.
- **Modelo de horas:** el saldo es del **cliente** (paquete comprado). Cada paseo de
  cada perro descuenta de ese saldo compartido. Se registra por perro para saber cuánto
  consumió cada uno. Saldo negativo = **en mora** (permitido, no bloquea).
- **Regla de consumo por paseo:** `consumido = mínimo(tiempo_cronometrado, 1 hora)`,
  editable al finalizar. Si se pasa de 1h, cuenta 1h; si se corta antes, cuenta lo real.
  El tope (1h) es configurable en Ajustes.
- **MVP solo en horas.** Sin manejo de dinero, tarifas ni descuentos (se difiere por
  complejidad: tarifas por cliente, descuentos por volumen).
- **Dos dispositivos** (teléfono + computador) usados por turnos, no en simultáneo.

### Fuera de alcance (MVP)

- Dinero: tarifas, valor por hora, descuentos, contabilidad monetaria.
- Base compartida multi-paseador o sincronización en tiempo real.
- Notificaciones, GPS, mapas.
- Vista pública del cliente en tiempo real (es por snapshot, al momento de la última sync).
- Revocar / dejar de compartir un link de cliente (solo se crea/actualiza en el MVP).

## 3. Stack

- **React + Vite + TypeScript**, SPA estática.
- **PWA instalable** con service worker (shell offline).
- **Google Identity Services (GIS)** para OAuth en el navegador (token client, PKCE),
  scope `https://www.googleapis.com/auth/drive.file`.
- **Google Sheets API** (bitácora/tablas) y **Google Drive API** (snapshots públicos).
- **IndexedDB** (caché local + outbox), **localStorage** (paseos activos).
- Pruebas con **vitest**. Gestor de paquetes **pnpm**.
- **Deploy en Cloudflare** vía `wrangler` (estáticos desde `./dist`), como `nathanredblur.dev`.
- Sin SQLite/WASM: el estado se calcula en TypeScript plegando movimientos.

## 4. Arquitectura

```
┌──────────────────────────────────────────────────────────────┐
│  SPA React + Vite (PWA) — teléfono / computador                │
│                                                                │
│  UI  ◀──lee──▶  Caché local (IndexedDB)   ◀──  Outbox (cola)   │
│  (listas,        · espejo de Clientes,          eventos/ops    │
│   botones,        Mascotas, mov. del mes         pendientes    │
│   cronómetros)    · saldos calculados            (offline)     │
│                        │                              │        │
│  localStorage: paseos activos (recuperación instantánea)       │
└────────────────────────┼──────────────────────────────┼───────┘
                          │ al cargar / online           │ al reconectar
                          ▼                              ▼ (en orden)
        ┌─────────────────────────────────────────────────────────┐
        │  Drive del paseador · carpeta "DogWalks/"                 │
        │  ┌───────────────────────────────────────────────────┐   │
        │  │  DogWalks_2026 (spreadsheet del año)               │   │
        │  │   • Clientes            • Movimientos_2026_07       │   │
        │  │   • Mascotas            • Movimientos_2026_08 ...   │   │
        │  │   • Saldos_Iniciales    • (opc.) Resumen/pivot      │   │
        │  └───────────────────────────────────────────────────┘   │
        │  • client-<id>.json  (snapshot público por cliente)       │
        └─────────────────────────────────────────────────────────┘
```

### Principios

- **La UI siempre lee de la caché local (IndexedDB)**, nunca directo de Sheets en cada
  interacción. Esto garantiza funcionamiento offline y respuesta instantánea. Sheets es
  el store real; se sincroniza con la caché en momentos definidos (ver §7).
- **Toda acción pasa por el outbox:** se aplica al instante en local y se envía a Sheets
  cuando hay internet, en orden. Nunca se espera por la red para responder al usuario.
- **Estado derivado:** saldos y paseos activos se calculan plegando los movimientos del
  mes actual sobre el saldo inicial del mes.

## 5. Unidades / módulos

Cada módulo tiene una responsabilidad única e interfaz definida, para poder entenderlo y
probarlo aislado.

| Módulo | Responsabilidad | Interfaz (aprox.) | Depende de |
|--------|-----------------|-------------------|------------|
| `auth` | Login Google, tokens, sesión | `signIn()`, `getToken()`, `signOut()`, `onExpiry()` | GIS |
| `sheetsClient` | Leer/escribir filas y metadatos del spreadsheet del año | `appendRows()`, `updateRow()`, `readTab()`, `getModifiedTime()`, `ensureWorkspace(year)` | Sheets/Drive API, `auth` |
| `driveShare` | Carpeta `DogWalks/` + crear/actualizar/compartir `client-<id>.json` | `ensureFolder()`, `upsertClientSnapshot(clientId, data)`, `getShareLink(clientId)` | Drive API, `auth` |
| `localStore` | Caché en IndexedDB + `localStorage` de paseos activos + cursor de lectura | `get/put(entity)`, `getActiveWalks()`, `setActiveWalk()`, `getReadCursor()`, `setReadCursor()` | IndexedDB |
| `outbox` | Cola persistente de operaciones pendientes | `enqueue(op)`, `flush()`, `pending()`, dedupe por `id` | `localStore`, `sheetsClient` |
| `sync` | Orquesta lectura incremental y flush del outbox | `refresh()`, `pushPending()`, política de refresco (§7) | `sheetsClient`, `outbox`, `localStore` |
| `domain` | Modelo puro: tipos, cálculo de saldo, regla de consumo, cierre mensual | funciones puras sin I/O | — |
| `ui` | Pantallas y componentes React | — | todos los anteriores |

`domain` es puro (sin I/O) para poder probar toda la lógica de negocio de forma aislada.

## 6. Modelo de datos (pestañas de Sheets)

Convención: `id` es un UUID generado en el cliente. Fechas en ISO 8601.

**`Clientes`** — `id | nombre | telefono | notas | activo | creado_en`

**`Mascotas`** — `id | cliente_id | nombre | notas | activa | creado_en`

**`Saldos_Iniciales`** — `mes (YYYY-MM) | cliente_id | horas_iniciales`
- Saldo de cierre del mes anterior, escrito como saldo de apertura del mes.

**`Movimientos_YYYY_MM`** (una hoja por mes) —
`id | fecha_hora | tipo | cliente_id | mascota_id | inicio | fin | horas | detalle | dispositivo`

- `tipo = horas_agregadas` → `horas = +N` (paquete pagado). Ej: `+30`, detalle `"paquete 30h"`.
- `tipo = paseo` → `mascota_id`, `inicio`, `fin`, `horas = −consumido`
  (`consumido = mín(fin−inicio, tope)`, editable).
- `tipo = ajuste` → `horas = ±N`, `detalle` = motivo (corrección manual).

**`Resumen`** *(opcional)* — pestaña con fórmulas/pivot para que la paseadora lea saldos
por cliente cómodamente dentro de Sheets. No la consume la app.

### Snapshot público del cliente

**`client-<id>.json`** en Drive (compartido "cualquiera con el link puede ver"):

```json
{
  "nombre": "…",
  "saldo_horas": 12.5,
  "estado": "al_dia | mora",
  "movimientos_recientes": [ { "fecha": "…", "tipo": "…", "horas": -1 } ],
  "actualizado_en": "2026-07-20T14:03:00Z"
}
```

- Se crea la primera vez que se genera el link de ese cliente (opt-in por cliente).
- Una vez existe, se **regenera automáticamente** al sincronizar cualquier movimiento que
  afecte a ese cliente (fin de paseo, horas agregadas, ajuste).

### Cálculos (módulo `domain`, funciones puras)

- **Saldo del cliente** = `horas_iniciales(mes_actual)` + `Σ horas` de sus movimientos del
  mes actual. `< 0` → **en mora**.
- **Consumo de un paseo** = `mín(fin − inicio, tope)`; `tope` por defecto 1h (Ajustes).
- **Paseo activo** = movimiento `tipo=paseo` con `inicio` y sin `fin`.
- **Cierre mensual** = por cada cliente, `saldo` al último instante del mes → fila en
  `Saldos_Iniciales` del mes siguiente. Si la app no se abre por uno o más meses (no hay
  fila de `Saldos_Iniciales` para el mes actual), el cálculo degrada con gracia: toma el
  saldo inicial del último mes disponible y pliega los movimientos de los meses
  intermedios que existan; si no hay ninguno, parte de `0`.
- **Cierre anual** = al detectar un año nuevo, se crea el spreadsheet del año (`DogWalks_YYYY`)
  en la carpeta, copiando `Clientes` y `Mascotas` y escribiendo el saldo de cierre de cada
  cliente como `Saldos_Iniciales` del primer mes. Mismo criterio de degradación con gracia
  si se saltó uno o más años.

## 7. Sincronización

### Escrituras (app → Sheets): inmediatas

1. La acción se aplica al instante en la caché local (UI reacciona ya).
2. Se encola en el outbox y se envía a Sheets (~1s, agrupando acciones seguidas).
   Si no hay internet, queda en cola y sube al reconectar, **en orden**.

### Lecturas (Sheets → app): por refresco

No hay push desde Sheets (requeriría backend). Se refresca en:

- **Al abrir/cargar** la app.
- **Al recuperar el foco** (visibilitychange / focus): cubre "creé algo en el computador,
  tomo el teléfono".
- **Manual** (deslizar para refrescar / botón).

Sin sondeo periódico.

**Refresco barato:** primero se consulta la fecha de modificación del spreadsheet
(metadato de Drive). Si no cambió → no se lee nada. Si cambió → se leen solo las filas
nuevas del mes actual (cursor de última fila leída) + `Clientes`/`Mascotas` completas
(son pequeñas). El cursor de última fila leída se persiste en IndexedDB (`localStore`).

### Concurrencia (teléfono + computador)

- Movimientos append-only → merge = unión de filas, sin conflicto.
- Edición de fila existente (ej. renombrar cliente en ambos lados) → "lo último gana"
  (riesgo bajo con un solo paseador).
- El cronómetro activo vive en el dispositivo que pasea; el otro no lo necesita en vivo.

## 8. Pantallas y flujos

**Pantallas (mobile-first):**

1. **Login** — "Iniciar sesión con Google". En el primer uso, crea/localiza el spreadsheet.
2. **Inicio / Paseos** — arriba "En paseo ahora" (cronómetros + botón Terminar); abajo,
   lista de perros por cliente, cada uno con botón grande **Iniciar**.
3. **Clientes** → **Detalle de cliente** — saldo (al día / en mora), perros, movimientos
   del mes, botones: Agregar horas, Compartir link, Editar, Agregar perro.
4. **Agregar horas** (paquete) — cantidad de horas + nota.
5. **Balance general** — totales del mes: horas vendidas / consumidas / pendientes,
   clientes en mora.
6. **Vista pública del cliente** — ruta aparte, sin login, solo lectura.
7. **Ajustes** — tope de paseo (default 60 min), estado de sync, cerrar sesión,
   (opcional) abrir el Sheet.

**Flujos clave:**

- **Iniciar paseo:** crea movimiento `paseo` (`inicio=ahora`, sin `fin`) → `localStorage`
  + outbox → Sheets. Cronómetro corre en la UI.
- **Terminar paseo:** calcula `consumido = mín(transcurrido, tope)` → modal editable →
  confirma → escribe `fin`+`horas` → outbox → Sheets → recalcula saldo → regenera snapshot
  público si el cliente tiene link.
- **Resiliencia:** al recargar, los paseos activos se reconstruyen desde `localStorage`/
  filas sin `fin`; el cronómetro continúa desde `inicio`.
- **Cierre mensual:** al detectar mes nuevo, calcula saldos de cierre → `Saldos_Iniciales`
  del nuevo mes + crea `Movimientos_YYYY_MM`.
- **Cierre anual:** al detectar año nuevo, crea el spreadsheet `DogWalks_YYYY` en la carpeta
  copiando `Clientes`/`Mascotas` y los saldos de cierre como `Saldos_Iniciales`.
- **Compartir link:** genera/actualiza `client-<id>.json` público y copia el link.

## 9. Manejo de errores y casos borde

- **Offline:** todo funciona local; indicador de sync (*sincronizado / N pendientes /
  sin conexión / error*). La cola persiste.
- **Token expira:** re-login silencioso; si falla, pide iniciar sesión sin perder datos.
- **Caída/refresco durante paseo:** recuperado desde local.
- **Paseo olvidado corriendo:** el tope aplica igual; opcional aviso "lleva mucho".
- **Saldo negativo (mora):** permitido, no bloquea iniciar paseos.
- **Editar horas de un paseo:** recalcula saldo (edición de fila del mes actual o ajuste).
- **Borrar cliente/perro con historial:** se **archiva** (`activo=false`), no se borra.
- **Fila inválida/editada a mano en Sheet:** parseo tolerante; se ignora con aviso.
- **Doble inicio del mismo perro:** se previene (no dos paseos activos de la misma mascota).
- **Falla al crear/compartir snapshot público:** no bloquea la operación; se reintenta en
  el siguiente flush.

## 10. Pruebas (vitest)

- **`domain` (unitarias):** cálculo de saldo (`inicial + movimientos`), regla
  `mín(transcurrido, tope)`, casos borde (corte por lluvia, exceso sobre el tope, ajustes,
  edición manual), cierre mensual y arrastre de saldo.
- **Reconstrucción de paseos activos** tras refresco (simular recarga con paseo activo en
  storage).
- **Outbox:** orden de envío, reintentos, dedupe por `id` de operación (protege contra
  reenviar la misma operación; no contra encolar la misma acción lógica dos veces desde
  dos dispositivos, aceptable por el uso "por turnos").
- **Cierre mensual con meses saltados:** saldo correcto cuando falta la fila de un mes
  intermedio en `Saldos_Iniciales`.
- **Cierre anual:** arrastre correcto de `Clientes`/`Mascotas` y saldos al nuevo spreadsheet.
- **Refresco incremental:** cursor de última fila, sin duplicar filas ya leídas.
- **Componentes:** iniciar/terminar cronómetro, modal de fin de paseo.
- **Mock solo en los bordes:** APIs de Google (Sheets/Drive), reloj inyectable,
  almacenamiento (IndexedDB/localStorage). La lógica de `domain` no se mockea.

## 11. Hosting y configuración

- **Deploy en Cloudflare** con `wrangler`, igual que `nathanredblur.dev`: build estático a
  `./dist`, servido vía `assets` (binding `ASSETS`, `directory: ./dist`), con
  `not_found_handling: "single-page-application"` para el ruteo SPA. Config en
  `wrangler.jsonc`; scripts `cloudflare:preview` (`wrangler dev`) y `cloudflare:deploy`
  (`pnpm build && wrangler deploy`).
- **Gestor de paquetes:** `pnpm` (como en el proyecto de referencia).
- OAuth Client ID de Google configurado para el origen de Cloudflare (y `localhost` en dev).
- APIs habilitadas en el proyecto de Google Cloud: Google Sheets API y Google Drive API.
