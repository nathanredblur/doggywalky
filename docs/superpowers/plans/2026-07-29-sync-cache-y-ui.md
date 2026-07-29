# Sync por cuenta, guarda de disparidad y ajustes de UI — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aislar el estado local por cuenta de Google (rebuild en login interactivo), evitar escrituras sobre una vista desactualizada del Sheet, y aplicar cinco ajustes de UI en las vistas de cliente y ajustes.

**Architecture:** El sync (`src/sync/sync.ts`) gana un método `rebuildForLogin({push})` que respeta la invariante "`ensurePeriodo` primero" para no romper el rollover de año, y una guarda de disparidad en `doPush` que reconcilia contra el Sheet antes de escribir. `App.tsx` orquesta el rebuild por cuenta comparando un `owner_id` en `localStorage`. Los ajustes de UI son cambios locales a componentes existentes.

**Tech Stack:** React 19 + Vite + TS, Vitest + Testing Library, IndexedDB (idb), Tailwind v4, Motion. Gates: `pnpm tsc --noEmit`, `pnpm lint`, `pnpm vitest run`.

**Spec:** `docs/superpowers/specs/2026-07-29-sync-cache-y-ui-design.md`

**Convenciones del repo:** trabajo en `main`; commits en modo imperativo, **sin** atribución de Claude; TDD estricto (test rojo → mínimo verde → refactor); correr gates antes de cada commit.

---

## File Structure

- `src/store/outbox.ts` — MODIFICAR: `clear()`.
- `src/store/localStore.ts` — MODIFICAR: `clearActiveWalks()`.
- `src/sync/sync.ts` — MODIFICAR: `SyncOutbox.clear`, `SyncLocal.clearActiveWalks`, guarda de disparidad en `doPush`, método `rebuildForLogin`.
- `src/app/AppState.tsx` — MODIFICAR: método `sincronizarAhora()` en el contexto.
- `src/App.tsx` — MODIFICAR: flag `interactive` en `enterApp`, `owner_id`, uso de `rebuildForLogin`.
- `src/ui/AjustesScreen.tsx` — MODIFICAR: botón "Sincronizar ahora".
- `src/ui/ClientesScreen.tsx` — MODIFICAR: quitar alta de mascota; texto de estado.
- `src/ui/ClienteDetailScreen.tsx` — MODIFICAR: texto de estado; desactivar rojo+confirmar; editar como ícono en header.
- `src/ui/ClientePublicoScreen.tsx` — MODIFICAR: texto de estado.
- `src/ui/components/Button.tsx` + `src/index.css` — MODIFICAR: variante `danger`.
- `src/ui/components/Icons.tsx` — CREAR: ícono de lápiz (`EditIcon`).

---

## Chunk 1: Primitivas de store/sync + guarda de disparidad (Feature B)

### Task 1: `Outbox.clear()`

**Files:**
- Modify: `src/store/outbox.ts`
- Modify: `src/sync/sync.ts` (interfaz `SyncOutbox`)
- Test: `src/store/outbox.test.ts`

- [ ] **Step 1: Escribir el test que falla**

En `src/store/outbox.test.ts`, agregar:

```ts
it("clear() elimina todas las operaciones pendientes", async () => {
  const outbox = new Outbox("test-outbox-clear");
  await outbox.open();
  await outbox.enqueue({ id: "1", tipo: "crear_cliente", payload: { id: "c1", nombre: "A", activo: true, creadoEn: "2026-01-01T00:00:00.000Z" } });
  await outbox.enqueue({ id: "2", tipo: "crear_cliente", payload: { id: "c2", nombre: "B", activo: true, creadoEn: "2026-01-01T00:00:00.000Z" } });
  expect(await outbox.pending()).toHaveLength(2);

  await outbox.clear();

  expect(await outbox.pending()).toHaveLength(0);
});
```

Ajustar el shape del `payload` a lo que ya usen los tests vecinos del archivo si difiere.

- [ ] **Step 2: Correr el test y verificar que falla**

Run: `pnpm vitest run src/store/outbox.test.ts -t "clear"`
Expected: FAIL — `outbox.clear is not a function`.

- [ ] **Step 3: Implementar `clear()`**

En `src/store/outbox.ts`, dentro de la clase `Outbox`, agregar (el object store se
llama `"outbox"` — confirmado en `outbox.ts:32`):

```ts
async clear(): Promise<void> {
  await this.conn.clear("outbox");
}
```

- [ ] **Step 4: Correr el test y verificar que pasa**

Run: `pnpm vitest run src/store/outbox.test.ts -t "clear"`
Expected: PASS.

- [ ] **Step 5: Agregar `clear` a la interfaz `SyncOutbox`**

En `src/sync/sync.ts`, en `interface SyncOutbox`:

```ts
export interface SyncOutbox {
  pending(): Promise<Operacion[]>;
  markSynced(id: string): Promise<void>;
  clear(): Promise<void>;
}
```

- [ ] **Step 6: Gates + commit**

Run: `pnpm tsc --noEmit && pnpm lint && pnpm vitest run src/store/outbox.test.ts`
Expected: todo verde.

```bash
git add src/store/outbox.ts src/store/outbox.test.ts src/sync/sync.ts
git commit -m "Add Outbox.clear() and expose it on SyncOutbox"
```

---

### Task 2: `LocalStore.clearActiveWalks()`

**Files:**
- Modify: `src/store/localStore.ts`
- Modify: `src/sync/sync.ts` (interfaz `SyncLocal`)
- Test: `src/store/localStore.test.ts`

- [ ] **Step 1: Escribir el test que falla**

En `src/store/localStore.test.ts`:

```ts
it("clearActiveWalks() elimina todos los paseos activos", () => {
  const store = new LocalStore("test-clear-walks");
  store.setActiveWalk({ id: "w1", clienteId: "c1", mascotaId: "m1", inicio: "2026-01-01T00:00:00.000Z" });
  store.setActiveWalk({ id: "w2", clienteId: "c1", mascotaId: "m2", inicio: "2026-01-01T00:00:00.000Z" });
  expect(store.getActiveWalks()).toHaveLength(2);

  store.clearActiveWalks();

  expect(store.getActiveWalks()).toHaveLength(0);
});
```

- [ ] **Step 2: Correr y verificar que falla**

Run: `pnpm vitest run src/store/localStore.test.ts -t "clearActiveWalks"`
Expected: FAIL — `store.clearActiveWalks is not a function`.

- [ ] **Step 3: Implementar**

En `src/store/localStore.ts`, junto a `clearActiveWalk`:

```ts
clearActiveWalks(): void {
  localStorage.removeItem(LS_ACTIVE_WALKS_KEY);
}
```

- [ ] **Step 4: Correr y verificar que pasa**

Run: `pnpm vitest run src/store/localStore.test.ts -t "clearActiveWalks"`
Expected: PASS.

- [ ] **Step 5: Agregar a la interfaz `SyncLocal`**

En `src/sync/sync.ts`, en `interface SyncLocal`, agregar junto a los otros `clear*`:

```ts
  clearActiveWalks: () => void;
```

- [ ] **Step 6: Gates + commit**

Run: `pnpm tsc --noEmit && pnpm lint && pnpm vitest run src/store/localStore.test.ts`

```bash
git add src/store/localStore.ts src/store/localStore.test.ts src/sync/sync.ts
git commit -m "Add LocalStore.clearActiveWalks() and expose it on SyncLocal"
```

---

### Task 3: Guarda de disparidad en `doPush` (Feature B)

**Contexto:** `doRefresh` (`sync.ts:362`) hace early-return si `cursor.modifiedTime === remoteModified` (barato) o re-lee y re-alinea el cursor si cambió. Reusamos eso: antes de escribir, `doRefresh` reconcilia; luego verificamos la última fila del tab del mes contra el cursor y, si no cuadra (carrera), lanzamos error para que los ops queden pendientes y se marque `lastSyncError`.

**Files:**
- Modify: `src/sync/sync.ts` (`doPush`)
- Test: `src/sync/sync.test.ts`

- [ ] **Step 1: Escribir los tests que fallan**

En `src/sync/sync.test.ts` (seguir el patrón de deps stub existente en el archivo — `sheets`, `outbox`, `local`, `now`, `dispositivo` con `vi.fn()`):

```ts
describe("doPush disparity guard (Feature B)", () => {
  it("reconcilia (doRefresh) antes de aplicar ops cuando el Sheet cambió", async () => {
    // cursor.modifiedTime distinto del remoto → debe leer tabs (refresh) antes de escribir.
    // Armar deps con una op pendiente y getModifiedTime que difiere del cursor.
    // Assert: se llamó readTab de clientes/mascotas/saldos (refresh corrió) ANTES de appendRows del op.
  });

  it("no reconcilia de más cuando modifiedTime coincide", async () => {
    // cursor.modifiedTime === remoto → doRefresh early-return; igual verifica última fila.
  });

  it("lanza y NO marca synced si la última fila no cuadra tras refrescar", async () => {
    // Tras refresh, readTab del tab del mes devuelve más filas que cursor.lastRow → throw.
    // Assert: outbox.markSynced NO se llamó; el error se propaga.
  });

  it("NO lanza al primer push de un mes nuevo (cursor.mes es el mes anterior)", async () => {
    // cursor.mes = mes previo, modifiedTime coincide → doRefresh early-return.
    // El chequeo de fila se OMITE porque cursor.mes !== mesActual (es rollover).
    // Assert: no throw; el op se aplica y se marca synced.
  });
});
```

Completar los stubs con datos concretos siguiendo los tests existentes de `doRefresh`/`pushPending` del mismo archivo (usar sus helpers de construcción de filas y cursor).

- [ ] **Step 2: Correr y verificar que fallan**

Run: `pnpm vitest run src/sync/sync.test.ts -t "disparity guard"`
Expected: FAIL (comportamiento aún no implementado).

- [ ] **Step 3: Implementar la guarda en `doPush`**

En `src/sync/sync.ts`, al inicio de `doPush`, tras obtener `ops`, insertar la reconciliación solo si hay ops:

```ts
async function doPush(): Promise<void> {
  const { spreadsheetId, folderId } = await resolveWorkspace();
  const ops = await deps.outbox.pending();

  if (ops.length > 0) {
    // Feature B: reconciliar con el remoto antes de escribir. doRefresh hace
    // early-return si modifiedTime no cambió (barato), o baja el remoto y
    // re-alinea el cursor si cambió, para no escribir sobre una vista vieja.
    await doRefresh();

    // Verificación explícita de la última fila, SOLO cuando el cursor ya
    // corresponde al mes actual. Un cursor de otro mes es un rollover (no una
    // disparidad) y no debe bloquear; el cursor ausente ya quedó poblado por el
    // doRefresh de arriba. Si el conteo no cuadra estando en el mes actual, otra
    // sesión escribió en la ventana de la carrera: no escribimos, se propaga el
    // error, los ops quedan pendientes y AuthenticatedShell marca el estado de
    // error de sync.
    const mesActual = mesDe(deps.now().toISOString());
    const cursorActual = await deps.local.getSyncCursor();
    if (cursorActual && cursorActual.mes === mesActual) {
      const filasActuales = await deps.sheets.readTab(spreadsheetId, movimientosTab(mesActual));
      if (filasActuales.length !== cursorActual.lastRow) {
        throw new Error(
          `Disparidad de sincronización en ${mesActual}: el Sheet tiene ` +
            `${filasActuales.length} filas y el cursor esperaba ` +
            `${cursorActual.lastRow}. Reintenta en unos segundos.`,
        );
      }
    }
  }

  const linkedClients = new Set(await deps.local.getClientesConLink());
  // …resto de doPush sin cambios (nowIso, affectedClients, loop, finally)…
}
```

Nota: `doRefresh`, `mesDe`, `movimientosTab` ya están en scope en el módulo.

- [ ] **Step 4: Correr y verificar que pasan**

Run: `pnpm vitest run src/sync/sync.test.ts -t "disparity guard"`
Expected: PASS.

- [ ] **Step 5: Correr toda la suite de sync (no romper nada)**

Run: `pnpm vitest run src/sync/sync.test.ts`
Expected: PASS (revisar tests de `pushPending` que ahora disparan un `doRefresh` interno — ajustar stubs de esos tests si asumían que push no leía tabs).

- [ ] **Step 6: Gates + commit**

Run: `pnpm tsc --noEmit && pnpm lint && pnpm vitest run src/sync/sync.test.ts`

```bash
git add src/sync/sync.ts src/sync/sync.test.ts
git commit -m "Reconcile with sheet before push and guard against row disparity"
```

---

## Chunk 2: Rebuild del caché por cuenta en login (Feature A)

### Task 4: `sync.rebuildForLogin({ push })`

**Contexto e invariante:** `ensurePeriodo` debe correr **antes** de que `resolveWorkspace` (dentro de `doPush`/`doRefresh`) cree la hoja del año, o `ensurePeriodo` saltará `rolloverFromPriorYear`. Secuencias:
- `push: true` (misma cuenta): `ensurePeriodo()` → `doPush()` → limpiar local + cursor → `doRefresh()`.
- `push: false` (otra cuenta): limpiar local + cursor + `outbox.clear()` + `clearActiveWalks()` → `ensurePeriodo()` → `doRefresh()`.

Devuelve `{ folderId }` (de `ensurePeriodo`) para que `enterApp` haga `setFolderId`.

**Files:**
- Modify: `src/sync/sync.ts` (interfaz `Sync` + `createSync`)
- Test: `src/sync/sync.test.ts`

- [ ] **Step 1: Escribir los tests que fallan**

```ts
describe("rebuildForLogin (Feature A)", () => {
  it("push:true — ensurePeriodo corre antes que cualquier resolución de workspace (rollover intacto)", async () => {
    // Año nuevo sin hoja: findWorkspace(year) null la primera vez → rollover corre.
    // Assert orden: ensureWorkspace de ensurePeriodo ocurre antes del primer readTab de doRefresh.
  });

  it("push:true — sube pendientes, limpia local y re-lee", async () => {
    // Assert: outbox.pending consultado (push), clear* de local llamados, doRefresh leyó tabs.
  });

  it("push:false — NO llama doPush, limpia local+outbox+paseos activos y re-lee", async () => {
    // Assert: outbox.pending/markSynced NO se llaman; outbox.clear() SÍ; local.clearActiveWalks() SÍ.
  });

  it("devuelve el folderId de ensurePeriodo", async () => {
    // Assert: resultado.folderId === folder devuelto por drive.ensureFolder.
  });
});
```

- [ ] **Step 2: Correr y verificar que fallan**

Run: `pnpm vitest run src/sync/sync.test.ts -t "rebuildForLogin"`
Expected: FAIL — método inexistente.

- [ ] **Step 3: Declarar en la interfaz `Sync`**

```ts
export interface Sync {
  pushPending(): Promise<void>;
  refresh(): Promise<void>;
  ensurePeriodo(): Promise<{ folderId: string }>;
  rebuildFromSheet(): Promise<void>;
  rebuildForLogin(opts: { push: boolean }): Promise<{ folderId: string }>;
}
```

- [ ] **Step 4a: Extraer el cuerpo de `ensurePeriodo` a un closure**

Para seguir el estilo del archivo (`doPush`/`doRefresh`/`resolveWorkspace` son closures que se llaman directo, nunca vía `this`), mover el cuerpo actual del método `ensurePeriodo` a un closure en el scope de `createSync`:

```ts
async function doEnsurePeriodo(): Promise<{ folderId: string }> {
  // …exactamente el cuerpo actual del método ensurePeriodo (sync.ts:456-496)…
}
```

Y que el método público delegue:

```ts
async ensurePeriodo() {
  return doEnsurePeriodo();
},
```

- [ ] **Step 4b: Implementar `rebuildForLogin` usando el closure**

```ts
async rebuildForLogin({ push }) {
  if (push) {
    // Misma cuenta: ensurePeriodo primero (rollover intacto), luego push,
    // luego limpiar y re-leer.
    const { folderId } = await doEnsurePeriodo();
    await doPush();
    await deps.local.clearClientes();
    await deps.local.clearMascotas();
    await deps.local.clearMovimientos();
    await deps.local.clearSaldosIniciales();
    await deps.local.clearSyncCursor();
    await doRefresh();
    return { folderId };
  }
  // Otra cuenta: descartar todo (sin subir) antes de ensurePeriodo, para que
  // no siembre Saldos_Iniciales con clientes ajenos.
  await deps.outbox.clear();
  await deps.local.clearClientes();
  await deps.local.clearMascotas();
  await deps.local.clearMovimientos();
  await deps.local.clearSaldosIniciales();
  await deps.local.clearSyncCursor();
  deps.local.clearActiveWalks();
  const { folderId } = await doEnsurePeriodo();
  await doRefresh();
  return { folderId };
}
```

- [ ] **Step 5: Correr y verificar que pasan**

Run: `pnpm vitest run src/sync/sync.test.ts -t "rebuildForLogin"`
Expected: PASS.

- [ ] **Step 6: Gates + commit**

Run: `pnpm tsc --noEmit && pnpm lint && pnpm vitest run src/sync/sync.test.ts`

```bash
git add src/sync/sync.ts src/sync/sync.test.ts
git commit -m "Add sync.rebuildForLogin with ensurePeriodo-first ordering"
```

---

### Task 5: Orquestación en `enterApp` (owner_id + interactive)

**Files:**
- Modify: `src/App.tsx`
- Test: `src/App.test.tsx`

- [ ] **Step 1: Escribir los tests que fallan**

En `src/App.test.tsx` (seguir el patrón de mocks del archivo: `@/google/auth`, `@/sync/sync`, etc.). Mockear `auth.getUser` con un `id` y `sync.rebuildForLogin`/`ensurePeriodo` como `vi.fn()`:

```ts
it("login interactivo con misma cuenta llama rebuildForLogin({push:true})", async () => {
  // localStorage["dogwalks:owner_id"] = "user-1"; getUser → {id:"user-1"}
  // Simular click en "Ingresar". Assert: rebuildForLogin llamado con {push:true}.
});

it("login interactivo con otra cuenta llama rebuildForLogin({push:false}) y guarda el nuevo owner_id", async () => {
  // owner_id previo "user-1"; getUser → {id:"user-2"}
  // Assert: rebuildForLogin({push:false}); luego localStorage owner_id === "user-2".
});

it("re-auth silenciosa NO dispara rebuild (usa ensurePeriodo)", async () => {
  // SIGNED_IN_KEY = "1", signInSilently → true. Assert: rebuildForLogin NO llamado; ensurePeriodo sí.
});

it("no actualiza owner_id si el rebuild falla", async () => {
  // rebuildForLogin rechaza. Assert: owner_id sin cambios; se muestra SignInErrorNotice.
});
```

- [ ] **Step 2: Correr y verificar que fallan**

Run: `pnpm vitest run src/App.test.tsx -t "owner_id|rebuildForLogin|silenciosa"`
Expected: FAIL.

- [ ] **Step 3: Implementar en `src/App.tsx`**

Agregar constante junto a `SIGNED_IN_KEY`:

```ts
const OWNER_ID_KEY = "dogwalks:owner_id";
```

Cambiar la firma de `enterApp` para recibir `interactive` y ramificar:

```ts
const enterApp = useCallback(
  async (s: AppSingletons, interactive: boolean): Promise<void> => {
    const user = await s.auth.getUser();
    posthog.identify(user.id, {
      ...(user.email !== undefined ? { email: user.email } : {}),
      ...(user.name !== undefined ? { name: user.name } : {}),
    });

    setAuthStatus("entering");

    if (interactive) {
      const prevOwner = localStorage.getItem(OWNER_ID_KEY);
      const sameAccount = prevOwner !== null && prevOwner === user.id;
      const { folderId: folder } = await s.sync.rebuildForLogin({ push: sameAccount });
      localStorage.setItem(OWNER_ID_KEY, user.id);
      setFolderId(folder);
    } else {
      const { folderId: folder } = await s.sync.ensurePeriodo();
      setFolderId(folder);
    }

    setAuthStatus("signed-in");
  },
  [],
);
```

Actualizar los dos call sites:
- En el `useEffect` de re-auth silenciosa: `await enterApp(s, false);`
- En `attemptSignIn`: `await enterApp(singletons, true);`

`owner_id` se escribe solo tras `rebuildForLogin` exitoso; si lanza, el `catch` existente muestra el `SignInErrorNotice` y no se actualiza.

- [ ] **Step 4: Correr y verificar que pasan**

Run: `pnpm vitest run src/App.test.tsx`
Expected: PASS.

- [ ] **Step 5: Gates + commit**

Run: `pnpm tsc --noEmit && pnpm lint && pnpm vitest run src/App.test.tsx`

```bash
git add src/App.tsx src/App.test.tsx
git commit -m "Rebuild cache per account on interactive login"
```

---

## Chunk 3: Ajustes de UI

### Task 6: #1 "Sincronizar ahora" (AppState + Ajustes)

**Files:**
- Modify: `src/app/AppState.tsx`
- Modify: `src/ui/AjustesScreen.tsx`
- Test: `src/ui/AjustesScreen.test.tsx`

- [ ] **Step 1: Test que falla (AjustesScreen)**

```ts
it("Sincronizar ahora llama sincronizarAhora y muestra confirmación", async () => {
  const sincronizarAhora = vi.fn().mockResolvedValue(undefined);
  // render AjustesScreen con un AppState mock que exponga sincronizarAhora
  await user.click(screen.getByRole("button", { name: /sincronizar ahora/i }));
  expect(sincronizarAhora).toHaveBeenCalledOnce();
  expect(await screen.findByText(/sincronizado ✓/i)).toBeInTheDocument();
});
```

- [ ] **Step 2: Correr y verificar que falla**

Run: `pnpm vitest run src/ui/AjustesScreen.test.tsx -t "Sincronizar ahora"`
Expected: FAIL.

- [ ] **Step 3: Agregar `sincronizarAhora` a `AppState`**

En `src/app/AppState.tsx`, junto a `reconstruirCache` (`:412`):

```ts
const sincronizarAhora = useCallback(async (): Promise<void> => {
  await sync.pushPending();
  await sync.refresh();
  await reloadState();
  posthog.capture("manual_sync");
}, [sync, reloadState]);
```

Agregar `sincronizarAhora: () => Promise<void>;` a `AppStateContextValue` y a `value`.

- [ ] **Step 4: Agregar el botón en `AjustesScreen`**

Reusar el patrón `RebuildStatus`. Agregar un segundo estado `syncStatus`/`syncError` y, en la sección "Sincronización", un botón "Sincronizar ahora" (encima de "Reconstruir caché") con estados "Sincronizando…" / "Sincronizado ✓" / "No se pudo sincronizar". Handler:

```ts
async function handleSincronizar() {
  setSyncStatus("working");
  setSyncError("");
  try {
    await sincronizarAhora();
    setSyncStatus("done");
  } catch (err) {
    setSyncError(err instanceof Error ? err.message : String(err));
    setSyncStatus("error");
  }
}
```

- [ ] **Step 5: Correr y verificar que pasa**

Run: `pnpm vitest run src/ui/AjustesScreen.test.tsx`
Expected: PASS.

- [ ] **Step 6: Gates + commit**

```bash
git add src/app/AppState.tsx src/ui/AjustesScreen.tsx src/ui/AjustesScreen.test.tsx
git commit -m "Add immediate-sync button to Ajustes"
```

---

### Task 7: #2 Quitar alta de mascota global

**Files:**
- Modify: `src/ui/ClientesScreen.tsx`
- Test: `src/ui/ClientesScreen.test.tsx`

- [ ] **Step 1: Ajustar/крear test**

Agregar un test que afirme que ya no existe el botón, y actualizar/eliminar los tests existentes que ejercen el alta de mascota desde esta pantalla:

```ts
it("no ofrece agregar mascota (se hace desde la vista de cliente)", () => {
  // render ClientesScreen
  expect(screen.queryByRole("button", { name: /agregar mascota/i })).not.toBeInTheDocument();
});
```

- [ ] **Step 2: Correr — el nuevo test falla (el botón aún existe)**

Run: `pnpm vitest run src/ui/ClientesScreen.test.tsx -t "no ofrece agregar mascota"`
Expected: FAIL.

- [ ] **Step 3: Eliminar el código de alta de mascota**

En `src/ui/ClientesScreen.tsx`: borrar `NuevaMascotaForm`, `MascotaFormState`, `MascotaFormProps`, los estados `showMascotaForm`/`mascotaForm`, `handleGuardarMascota`, el bloque `{showMascotaForm && (...)}` y el botón "Agregar mascota" (`:241-243`). Quitar `agregarMascota` del destructuring de `useAppState()`. La sección "Acciones" queda solo con "Agregar cliente" (sin el condicional `!showMascotaForm`).

- [ ] **Step 4: Correr toda la suite de la pantalla**

Run: `pnpm vitest run src/ui/ClientesScreen.test.tsx`
Expected: PASS (borrar/ajustar los tests obsoletos de alta de mascota).

- [ ] **Step 5: Gates + commit**

```bash
git add src/ui/ClientesScreen.tsx src/ui/ClientesScreen.test.tsx
git commit -m "Remove global add-pet action from Clientes screen"
```

---

### Task 8: #3 Texto de estado "Saldo a favor" / "Debe horas"

**Files:**
- Modify: `src/ui/ClientesScreen.tsx`, `src/ui/ClienteDetailScreen.tsx`, `src/ui/ClientePublicoScreen.tsx`
- Test: los `*.test.tsx` correspondientes

**Nota:** cambiar **solo el texto mostrado**; NO tocar el dominio `EstadoCuenta` (`"al_dia" | "mora"`) ni `data-estado`.

- [ ] **Step 1: Tests que fallan**

Actualizar asserts existentes de `/al día/i` → `/saldo a favor/i` y `/mora/i` → `/debe horas/i` en los tres archivos de test (buscar "al día"/"mora"). Agregar, si no existe, un assert por pantalla del texto nuevo según el saldo.

- [ ] **Step 2: Correr y verificar que fallan**

Run: `pnpm vitest run src/ui/ClientesScreen.test.tsx src/ui/ClienteDetailScreen.test.tsx src/ui/ClientePublicoScreen.test.tsx`
Expected: FAIL en los asserts de texto.

- [ ] **Step 3: Cambiar los textos**

- `ClientesScreen.tsx` (~`:225`): `{enMora ? "mora" : "al día"}` → `{enMora ? "Debe horas" : "Saldo a favor"}`.
- `ClienteDetailScreen.tsx` (`DetalleHeader`, ~`:404`): idem.
- `ClientePublicoScreen.tsx` (~`:165`): `{enMora ? "mora" : "al día"}` → `{enMora ? "Debe horas" : "Saldo a favor"}`.

- [ ] **Step 4: Correr y verificar que pasan**

Run: `pnpm vitest run src/ui/ClientesScreen.test.tsx src/ui/ClienteDetailScreen.test.tsx src/ui/ClientePublicoScreen.test.tsx`
Expected: PASS.

- [ ] **Step 5: Gates + commit**

```bash
git add src/ui/ClientesScreen.tsx src/ui/ClienteDetailScreen.tsx src/ui/ClientePublicoScreen.tsx src/ui/*.test.tsx
git commit -m "Replace 'al día'/'mora' labels with 'Saldo a favor'/'Debe horas'"
```

---

### Task 9: #4 "Desactivar" en rojo + confirmación

**Files:**
- Modify: `src/ui/components/Button.tsx`, `src/index.css`
- Modify: `src/ui/ClienteDetailScreen.tsx` (`AccionesSection`)
- Test: `src/ui/components/Button.test.tsx` (si existe), `src/ui/ClienteDetailScreen.test.tsx`

- [ ] **Step 1: Test de la variante `danger`**

Si hay `Button.test.tsx`, agregar un test que verifique que `variant="danger"` aplica `btn-danger`. Además, en `ClienteDetailScreen.test.tsx`:

```ts
it("Desactivar pide confirmación y solo desactiva al confirmar", async () => {
  const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
  // render detalle de un cliente activo; click "Desactivar cliente"
  // Assert: editarCliente NO llamado. Luego confirm→true y click: sí llamado con activo:false.
});
```

- [ ] **Step 2: Correr y verificar que falla**

Run: `pnpm vitest run src/ui/ClienteDetailScreen.test.tsx -t "Desactivar"`
Expected: FAIL.

- [ ] **Step 3: Agregar variante `danger`**

En `src/ui/components/Button.tsx`:

```ts
type ButtonVariant = "primary" | "secondary" | "danger";
const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: "btn-primary",
  secondary: "btn-secondary",
  danger: "btn-danger",
};
```

En `src/index.css`, dentro de `@layer components`, tras `.btn-secondary`:

```css
.btn-danger {
  @apply inline-flex h-12 items-center justify-center rounded-sm px-6
    text-base font-medium leading-tight transition-colors
    focus-visible:outline-2 focus-visible:outline-offset-2
    focus-visible:outline-ink disabled:cursor-not-allowed
    border border-error bg-canvas text-error hover:bg-error hover:text-on-primary
    active:bg-error-hover active:text-on-primary disabled:border-border-strong
    disabled:text-muted-soft disabled:bg-canvas;
}
```

(Verificar que existan los tokens `border-error`/`text-error`/`bg-error`/`bg-error-hover` en el tema Tailwind; `--color-error`/`--color-error-hover` ya están en `index.css`. Si el util `bg-error-hover` no existe, usar `hover:bg-error` y omitir el active tint.)

- [ ] **Step 4: Aplicar en `AccionesSection`**

En `ClienteDetailScreen.tsx`, el botón de toggle de activo:

```tsx
<Button
  type="button"
  variant={activo ? "danger" : "secondary"}
  onClick={props.onToggleActivo}
>
  {activo ? "Desactivar cliente" : "Activar cliente"}
</Button>
```

Y en `ClienteDetailContent`, envolver la desactivación con confirmación (pasar el nombre):

```ts
onToggleActivo={() => {
  if (cliente.activo && !window.confirm(`¿Desactivar a ${cliente.nombre}? Podrás reactivarlo luego.`)) {
    return;
  }
  void editarCliente({ ...cliente, activo: !cliente.activo });
}}
```

- [ ] **Step 5: Correr y verificar que pasan**

Run: `pnpm vitest run src/ui/ClienteDetailScreen.test.tsx`
Expected: PASS.

- [ ] **Step 6: Gates + commit**

```bash
git add src/ui/components/Button.tsx src/index.css src/ui/ClienteDetailScreen.tsx src/ui/ClienteDetailScreen.test.tsx
git commit -m "Make deactivate-client action red and confirmed"
```

---

### Task 10: #5 "Editar" como ícono en el header

**Files:**
- Create: `src/ui/components/Icons.tsx` (`EditIcon`)
- Modify: `src/ui/ClienteDetailScreen.tsx` (`DetalleHeader`, `AccionesSection`, wiring)
- Test: `src/ui/ClienteDetailScreen.test.tsx`

- [ ] **Step 1: Test que falla**

```ts
it("el header expone un botón de editar que navega a la ruta de edición", async () => {
  // render detalle; click en botón con name /editar cliente/i
  // Assert: navega a /clientes/:id/editar (o que el destino "Editar cliente" del Route mock aparece)
});

it("Acciones ya no tiene un botón 'Editar' de ancho completo", () => {
  // Assert: dentro de la sección Acciones no está el botón "Editar" (sí en el header)
});
```

Ajustar los asserts existentes que buscaban el botón "Editar" en Acciones.

- [ ] **Step 2: Correr y verificar que falla**

Run: `pnpm vitest run src/ui/ClienteDetailScreen.test.tsx -t "editar"`
Expected: FAIL.

- [ ] **Step 3: Crear `EditIcon`**

`src/ui/components/Icons.tsx` (mismo estilo de línea que `NavIcons.tsx`):

```tsx
import type { SVGProps } from "react";

export function EditIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={18}
      height={18}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}
```

- [ ] **Step 4: Mover Editar al header**

En `DetalleHeader`, agregar prop `onEditar: () => void` y renderizar un botón-ícono en la fila del título (junto al nombre o alineado a la derecha, antes de los enlaces de WhatsApp):

```tsx
<button
  type="button"
  aria-label="Editar cliente"
  onClick={onEditar}
  className="inline-flex size-9 shrink-0 items-center justify-center rounded-full
    text-muted transition-colors hover:bg-surface-soft hover:text-ink"
>
  <EditIcon />
</button>
```

Quitar el `<Button>` "Editar" de `AccionesSection` (y su prop `onEditar` de ahí). En `ClienteDetailContent`, pasar `onEditar={() => void navigate(\`/clientes/${clienteId}/editar\`)}` al `DetalleHeader` en lugar de a `AccionesSection`.

- [ ] **Step 5: Correr y verificar que pasan**

Run: `pnpm vitest run src/ui/ClienteDetailScreen.test.tsx`
Expected: PASS.

- [ ] **Step 6: Gates finales + commit**

Run: `pnpm tsc --noEmit && pnpm lint && pnpm vitest run`
Expected: toda la suite verde.

```bash
git add src/ui/components/Icons.tsx src/ui/ClienteDetailScreen.tsx src/ui/ClienteDetailScreen.test.tsx
git commit -m "Move edit-client action to a header icon button"
```

---

## Verificación final

- [ ] `pnpm tsc --noEmit` — sin errores.
- [ ] `pnpm lint` — sin warnings.
- [ ] `pnpm vitest run` — toda la suite verde.
- [ ] Revisión manual con @superpowers:verification-before-completion antes de declarar terminado.
- [ ] (Opcional, si el usuario lo pide) `pnpm cloudflare:deploy` y/o `git push origin main`.
