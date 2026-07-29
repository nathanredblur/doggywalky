# Diseño: integridad de caché por cuenta, guarda de sincronización y ajustes de UI

Fecha: 2026-07-29
Estado: aprobado para planificación

## Contexto y problema

DogWalks Tracker es una PWA offline-first (React + Vite + TS) cuyo backend son
Google Sheets/Drive del propio usuario. El estado local vive en dos IndexedDB de
**nombre fijo, compartidas entre todas las cuentas del navegador**:

- `dogwalks` (`LocalStore`): clientes, mascotas, movimientos, saldos iniciales,
  el cursor de sync (`{ modifiedTime, mes, lastRow }`) y el set de links públicos.
  Los paseos activos van en `localStorage`.
- `dogwalks-outbox` (`Outbox`): operaciones pendientes de subir.

Ni `signOut()` (que solo limpia el token en memoria) ni el flujo "Usar otra
cuenta" limpian esas bases. Consecuencia: al cambiar de cuenta de Google, la
sesión nueva hereda el caché y el outbox de la cuenta anterior. Esto produce:

1. **Sangrado de datos entre cuentas**: la cuenta nueva ve clientes/movimientos
   de la anterior hasta que un sync los sobreescriba.
2. **Cursor de sync corrupto**: el `syncCursor` de una hoja se reutiliza contra
   una hoja distinta → lecturas incrementales incorrectas.
3. **Push a la hoja equivocada**: pendientes de la cuenta A subidos a la hoja de
   B (o un HTTP 403 `PERMISSION_DENIED` si B es solo-lectura sobre la hoja de A).

Este documento cubre dos features de integridad de sync (A y B) y cinco ajustes
de UI (addendum). Son subsistemas independientes pero se planifican juntos.

## Objetivos

- Aislar el estado local por cuenta: al iniciar sesión con otra cuenta, no debe
  quedar rastro del caché ni del outbox anterior.
- No perder trabajo hecho offline cuando se reingresa con la **misma** cuenta.
- Evitar escribir sobre una vista desactualizada de la hoja.
- Aplicar cinco mejoras puntuales de UI/UX.

## No objetivos

- Namespacing del caché por `user.id` (se descartó a favor de rebuild en login).
- Resolver colaboración multi-cuenta / otorgar permisos de escritura.
- Reconstruir en cada recarga (solo en login interactivo).
- Cambiar el modelo de dominio `EstadoCuenta` (`"al_dia" | "mora"`): solo cambia
  el **texto mostrado**, no los valores internos ni la lógica de saldo.

---

## Feature A — Rebuild del caché por cuenta, en login interactivo

### Identidad del dueño del caché

Nueva clave en `localStorage`: `dogwalks:owner_id`, con el `user.id` de Google
dueño del caché local actual. Se lee al entrar y se escribe **solo tras un
rebuild exitoso**.

### Disparador

Solo el login interactivo (`attemptSignIn` → `enterApp`). La re-auth silenciosa
de recarga **no** dispara rebuild: siempre es la misma cuenta (usa la sesión
persistida, no puede cambiar de cuenta). `enterApp` recibe un flag
`interactive: boolean`; la rama silenciosa del `useEffect` lo llama con `false`.

### Interacción crítica: `ensurePeriodo` debe correr antes de resolver el workspace

`ensurePeriodo` es el único lugar que dispara el rollover de año
(`rolloverFromPriorYear`: copia clientes/mascotas del año anterior y arrastra los
saldos de cierre como apertura del año nuevo). Lo detecta con un
`findWorkspace(year)` **antes** de su propio `ensureWorkspace` (`sync.ts:462-467`):
si la hoja del año aún no existe (`preExisting === null`), corre el rollover.

Tanto `doPush` como `doRefresh` empiezan con `resolveWorkspace()` →
`ensureWorkspace`, que **crea la hoja del año si no existe**. Por eso, si el
rebuild corre antes de `ensurePeriodo`, la hoja ya existirá y `ensurePeriodo`
saltará el rollover — perdiendo los saldos de apertura en el primer login
interactivo de un año nuevo (regresión de correctitud).

**Invariante:** `ensurePeriodo()` corre **primero**, sobre un caché local que
pertenece a la cuenta actual, y solo después las mitades push/refresh del
rebuild. Para lograr "caché de la cuenta actual" en el caso de cambio de cuenta,
el wipe ocurre **antes** de `ensurePeriodo` (queda vacío → no siembra
`Saldos_Iniciales` con clientes ajenos, y el rollover lee del Sheet del año
anterior, no del caché local).

### Lógica al entrar (interactivo)

Tras `posthog.identify(user.id)` (que ya obtiene `user.id`):

1. Leer `ownerId = localStorage["dogwalks:owner_id"]`.
2. `sameAccount = ownerId !== null && ownerId === user.id`.
3. **Misma cuenta** — secuencia: `ensurePeriodo()` (con el caché válido de la
   cuenta; rollover detectado bien) → `doPush()` (sube pendientes a la hoja ya
   asegurada) → limpiar caché local + cursor → `doRefresh()`. No se pierde
   trabajo offline. Conserva links públicos y paseos activos.
4. **Otra cuenta o primer login** (`ownerId` ausente o distinto) — secuencia:
   limpiar caché local + cursor + **outbox** + **paseos activos** (sin `doPush`) →
   `ensurePeriodo()` (con caché vacío: no siembra saldos ajenos; rollover
   detectado bien) → `doRefresh()`.
5. Si todo tuvo éxito: `localStorage["dogwalks:owner_id"] = user.id`.

`enterApp` orquesta estos pasos a nivel del singleton `sync` (no vía `AppState`);
`AppState` monta después y hace su `reloadState` inicial leyendo el caché ya
reconstruido. La composición exacta (método nuevo en `sync` vs. orquestar los
pasos públicos existentes desde `enterApp`) se decide en el plan; lo fijo es la
secuencia de arriba y la invariante de `ensurePeriodo`-primero.

### Cambios de API

- `Outbox` gana `clear(): Promise<void>` (borra todos los pendientes). Se agrega
  a la interfaz estructural `SyncOutbox` en `sync.ts`.
- `LocalStore` gana `clearActiveWalks(): void` (hoy solo existe
  `clearActiveWalk(id)` por-id, `localStore.ts:232`): un borrado masivo
  (`localStorage.removeItem("dogwalks:active_walks")`) para el caso de cambio de
  cuenta.
- La orquestación del rebuild-en-login compone `ensurePeriodo` + push/clear/
  refresh según las secuencias de arriba. Si se opta por un método nuevo en
  `sync` (p. ej. `rebuildForLogin({ push })`), debe respetar la invariante de
  `ensurePeriodo`-primero; `rebuildFromSheet` actual (manual, en Ajustes) se
  mantiene sin cambios de firma.

### Manejo de errores y edge cases

- `doPush` falla (misma cuenta): abortar el rebuild, dejar caché + outbox
  intactos, clasificar el error y mostrar `SignInErrorNotice`. No se limpia nada.
  No se actualiza `owner_id` (el próximo intento reintenta).
- `doRefresh` falla tras el wipe (cuenta nueva): el caché queda vacío; la hoja es
  la fuente de verdad y un refresh posterior (mount/focus) lo reconstruye. Se
  marca `lastSyncError`. No se actualiza `owner_id`.
- `owner_id` ausente (usuarios previos a esta feature): se trata como cuenta
  nueva → un rebuild-descartando una sola vez en el próximo login interactivo,
  auto-sanando el caché heredado.

---

## Feature B — Guarda de disparidad antes de escribir (auto-refresh)

### Chequeo

Dentro de `doPush`, antes de aplicar los ops (si hay ops pendientes):

1. `cursor = local.getSyncCursor()`.
2. `remoteModified = sheets.getModifiedTime(spreadsheetId)`.
3. **Disparidad de spreadsheet** si `cursor` es `undefined` o
   `cursor.modifiedTime !== remoteModified` (señal a nivel spreadsheet: cubre
   cambios en cualquier pestaña).

Al detectar disparidad: ejecutar `doRefresh()` primero (baja los cambios y
re-alinea el cursor), y **luego** aplicar los ops.

### Verificación explícita de la última fila

Como salvaguarda concreta (requisito explícito "revisar cuál es la última fila
antes de escribir): tras reconciliar, antes de aplicar un op de movimiento sobre
el tab del mes, leer el tab y comparar su conteo real de filas con
`cursor.lastRow` (cuando `cursor.mes === mesActual`). En operación normal, tras
el refresh deben coincidir.

### Si la disparidad persiste

Si tras `doRefresh` el conteo sigue sin cuadrar (carrera: la hoja volvió a
cambiar) **o** el `doRefresh`/`getModifiedTime` falla: **no** se escribe en
silencio. Se propaga el error para que `AuthenticatedShell` marque
`lastSyncError` (superficie ya existente vía `useSyncStatus`); los ops quedan en
el outbox para el próximo intento. No se agrega modal nuevo.

### Edge cases

- Cursor ausente (primer push tras rebuild): se trata como disparidad → refresh
  antes de escribir.
- Doble push sin refresh intermedio: el segundo push ve `modifiedTime` cambiado
  por la propia escritura previa → dispara un refresh extra, inofensivo
  (auto-sana). Costo: una lectura de más.

---

## Addendum — Cinco ajustes de UI

Subsistema independiente del sync; toca vistas de cliente, la lista y ajustes.

### #1 — "Sincronizar ahora" en Ajustes

En la sección "Sincronización" de `AjustesScreen` (junto a "Reconstruir caché"),
un botón **"Sincronizar ahora"**. Como `AjustesScreen` consume `useAppState()` y
el contexto **no** expone `sync` (solo `reconstruirCache`, `AppState.tsx:412-416`),
se agrega un método nuevo a `AppStateContextValue`, p. ej. `sincronizarAhora()`,
que hace `sync.pushPending()` → `sync.refresh()` → `reloadState()` (para que los
datos bajados se reflejen sin esperar al próximo focus/visibility), replicando
cómo `reconstruirCache` envuelve `sync.rebuildFromSheet()` + `reloadState()`.
Estados en el botón: idle → "Sincronizando…" → éxito ("Sincronizado ✓") o error
("No se pudo sincronizar"). **No** es el rebuild destructivo (ese ya está al
lado). Reusa el patrón de estado de `handleReconstruir`.

### #2 — Quitar "Agregar mascota" global

En `ClientesScreen.tsx`: eliminar el botón "Agregar mascota"
(`ClientesScreen.tsx:241-243`), el componente `NuevaMascotaForm`, el tipo
`MascotaFormState`, el estado `showMascotaForm`/`mascotaForm`, el handler
`handleGuardarMascota` y `agregarMascota` del destructuring de `useAppState`. La
sección "Acciones" queda solo con "Agregar cliente". El alta de perros sigue
disponible en la vista de cliente ("Agregar perro"). `agregarMascota` en
`AppState` se conserva (lo usa `ClienteDetailScreen`).

### #3 — Texto de estado más claro

Cambiar solo el **texto mostrado** del estado (el dominio `EstadoCuenta` sigue
siendo `"al_dia" | "mora"`):

- `"al_dia"` → **"Saldo a favor"** (verde, `text-al-dia`).
- `"mora"` → **"Debe horas"** (rojo, `text-mora`).

Aplica en las tres superficies que hoy muestran "al día"/"mora":
`ClientesScreen.tsx` (chip de la lista, ~línea 225), `ClienteDetailScreen.tsx`
(`DetalleHeader`, ~línea 404) y `ClientePublicoScreen.tsx` (~línea 165). Con
saldo exactamente 0.0 h se muestra "Saldo a favor" (umbral de mora es `< 0`).

### #4 — "Desactivar cliente" en rojo + confirmación

- Agregar variante `danger` a `Button` (`ButtonVariant` + `VARIANT_CLASS`) y una
  clase `.btn-danger` en `index.css` basada en `--color-error`/`--color-error-hover`.
- En `AccionesSection` (`ClienteDetailScreen.tsx`), el botón de desactivar:
  cuando `activo` es `true`, usa `variant="danger"` y pide confirmación con
  `window.confirm("¿Desactivar a <nombre>? Podrás reactivarlo luego.")` antes de
  llamar a `editarCliente`. Cuando está inactivo, "Activar cliente" queda
  `secondary` sin confirmación.

### #5 — "Editar" como ícono en el header

- Mover la acción "Editar" de `AccionesSection` al header (`DetalleHeader`), como
  botón-ícono de lápiz (SVG inline siguiendo el patrón de `NavIcons.tsx`),
  pequeño, en la fila del título del cliente, con `aria-label="Editar cliente"`.
- Quitar el botón "Editar" full-width de `AccionesSection`.
- La navegación sigue siendo `navigate(/clientes/:id/editar)`.

---

## Testing

TDD en todos los casos; no romper los tests existentes.

**Feature A** (tests de orquestación de `enterApp` y de `sync`):
- Misma cuenta: sube pendientes y reconstruye sin pérdida de datos.
- Otra cuenta: descarta local **y outbox** sin `doPush` (verificar que push no
  corre), reconstruye limpio, limpia paseos activos.
- `owner_id` se persiste solo tras éxito; un fallo lo deja sin actualizar.
- Login silencioso no dispara rebuild.
- **Rollover de año**: primer login interactivo de un año nuevo (misma cuenta y
  cuenta nueva) corre `rolloverFromPriorYear` (no se salta por resolver el
  workspace antes de `ensurePeriodo`).
- Mock de `auth.getUser` con ids iguales/distintos.

**Feature B** (tests de `sync`):
- `modifiedTime` igual → no hay refresh extra antes del push.
- `modifiedTime` distinto → `doRefresh` corre antes de aplicar ops.
- Conteo de filas persistentemente distinto / refresh fallido → propaga error y
  deja ops en el outbox.

**Addendum UI**:
- #1: click en "Sincronizar ahora" llama push+refresh y muestra estados.
- #2: `ClientesScreen` ya no ofrece agregar mascota; alta de perro sigue en
  detalle.
- #3: las tres vistas muestran "Saldo a favor"/"Debe horas" según el saldo
  (actualizar asserts existentes de "al día"/"mora").
- #4: desactivar es rojo, confirma y solo desactiva al confirmar; reactivar no
  confirma.
- #5: el header expone un botón "Editar cliente" que navega a la ruta de edición;
  Acciones ya no tiene "Editar" (actualizar asserts existentes).

## Archivos afectados (estimado)

- `src/sync/sync.ts` — `SyncOutbox.clear`, orquestación del rebuild-en-login
  (`ensurePeriodo`-primero), guarda de disparidad en `doPush`.
- `src/store/outbox.ts` — `clear()`.
- `src/store/localStore.ts` — `clearActiveWalks()`.
- `src/app/AppState.tsx` — método `sincronizarAhora()` (push + refresh +
  reloadState) para el botón de Ajustes.
- `src/App.tsx` — flag `interactive` en `enterApp`, orquestación del rebuild por
  cuenta, `owner_id`.
- `src/ui/AjustesScreen.tsx` — botón "Sincronizar ahora".
- `src/ui/ClientesScreen.tsx` — quitar agregar-mascota; texto de estado.
- `src/ui/ClienteDetailScreen.tsx` — texto de estado; desactivar rojo+confirmar;
  editar como ícono en header.
- `src/ui/ClientePublicoScreen.tsx` — texto de estado.
- `src/ui/components/Button.tsx` + `src/index.css` — variante `danger`.
- Tests colocados de cada uno.
