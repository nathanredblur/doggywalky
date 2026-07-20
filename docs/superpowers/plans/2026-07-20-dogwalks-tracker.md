# DogWalks Tracker — Plan de Implementación

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** App web (SPA + PWA) sin backend para que una paseadora registre horas de paseo por cliente, con datos en su propio Google Sheets/Drive, funcionamiento offline y link público por cliente.

**Architecture:** Frontend-only React + Vite + TS. El estado se calcula en TypeScript plegando "movimientos" (event-sourcing ligero) sobre saldos iniciales mensuales/anuales. La UI lee de una caché local (IndexedDB) y una cola (outbox) sincroniza con Google Sheets; los snapshots públicos por cliente van a Google Drive como JSON compartido. Deploy en Cloudflare vía wrangler.

**Tech Stack:** React 19, Vite, TypeScript (strict), vitest + @testing-library/react + jsdom + fake-indexeddb, `idb`, `dayjs` (fechas/duraciones), react-router-dom, vite-plugin-pwa, Google Identity Services + Sheets/Drive REST, oxlint + oxfmt, pnpm, wrangler (Cloudflare).

**Spec de referencia:** `docs/superpowers/specs/2026-07-20-dogwalks-tracker-design.md`

---

## Convenciones del plan

- **TDD estricto:** primero el test que falla, se corre para verlo fallar, luego la implementación mínima, se corre para verlo pasar, y commit.
- **Comandos con pnpm.** Todos los tests: `pnpm test` (vitest). Un archivo: `pnpm test <ruta>`.
- **Commits frecuentes**, mensaje en imperativo, ≤72 chars, sin atribución a Claude.
- **`domain` es puro** (sin I/O): toda la lógica de negocio se prueba sin mocks. Solo se mockean los bordes (Google API vía `fetch`, IndexedDB vía `fake-indexeddb`, reloj y `crypto.randomUUID` inyectables).
- **Reloj inyectable:** las funciones que necesitan "ahora" reciben un `now: () => Date` o un timestamp; nunca llaman a `Date.now()` directamente en `domain`.
- **Fechas con `dayjs`:** usar `dayjs` para parsear/formatear (`mesDe` → `dayjs(iso).format("YYYY-MM")`), calcular duraciones y mostrar tiempos. En `domain`, **siempre** con entrada explícita (`dayjs(iso)`), nunca `dayjs()` sin argumento (rompería el determinismo/tests).
- Referencia de estilo de UI: usar la skill `@frontend-design` al construir pantallas.

---

## Estructura de archivos

```
dogwalks-tracker/
├─ package.json, pnpm-lock.yaml, tsconfig.json, vite.config.ts, vitest.config.ts
├─ wrangler.jsonc                      # deploy Cloudflare
├─ .oxlintrc.json                      # lint
├─ index.html
├─ public/                             # iconos PWA, manifest assets
├─ src/
│  ├─ main.tsx                         # bootstrap React + router
│  ├─ App.tsx                          # layout + rutas
│  ├─ config.ts                        # constantes (scopes, nombres de carpeta/tabs)
│  ├─ domain/
│  │  ├─ types.ts                      # tipos de dominio + operaciones outbox
│  │  ├─ saldo.ts                      # cálculo de saldo, estado, consumo de paseo
│  │  ├─ paseos.ts                     # helpers de paseos activos
│  │  ├─ cierre.ts                     # cierre mensual y anual (puro)
│  │  └─ *.test.ts
│  ├─ store/
│  │  ├─ localStore.ts                 # IndexedDB (idb) + localStorage (paseos activos, cursor)
│  │  ├─ outbox.ts                     # cola persistente de operaciones
│  │  └─ *.test.ts
│  ├─ google/
│  │  ├─ auth.ts                       # Google Identity Services (token)
│  │  ├─ sheetsClient.ts               # REST Sheets/Drive: workspace, filas, metadatos
│  │  ├─ driveShare.ts                 # carpeta + snapshot público por cliente
│  │  ├─ rowMapping.ts                 # (de)serializar filas <-> tipos de dominio
│  │  └─ *.test.ts
│  ├─ sync/
│  │  ├─ sync.ts                       # orquesta refresco (lectura) + push (outbox)
│  │  └─ sync.test.ts
│  ├─ app/
│  │  ├─ AppState.tsx                  # contexto: estado en memoria + acciones
│  │  ├─ useActiveWalks.ts             # hook de cronómetros con recuperación
│  │  └─ *.test.tsx
│  └─ ui/
│     ├─ LoginScreen.tsx
│     ├─ PaseosScreen.tsx              # inicio: en paseo ahora + lista de perros
│     ├─ ClientesScreen.tsx
│     ├─ ClienteDetalleScreen.tsx
│     ├─ AgregarHorasScreen.tsx
│     ├─ BalanceScreen.tsx
│     ├─ AjustesScreen.tsx
│     ├─ ClientePublicoScreen.tsx      # vista pública (sin login)
│     ├─ components/                   # botones, indicador de sync, etc.
│     └─ *.test.tsx
└─ docs/superpowers/...
```

---

## Chunk 1: Scaffold del proyecto y tooling

**Objetivo:** proyecto Vite + React + TS que compila, con vitest, lint/format y guardrails, y un test trivial en verde. Establece los raíles antes de escribir lógica.

### Task 1.1: Inicializar proyecto Vite + React + TS

**Files:**
- Create: `package.json`, `tsconfig.json`, `tsconfig.node.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/App.tsx`, `.gitignore`

- [ ] **Step 1: Scaffold con pnpm**

```bash
pnpm create vite@latest . --template react-ts
pnpm install
```

Si el directorio no está vacío, crear en carpeta temporal y mover archivos, conservando `docs/` y `.git/`.

- [ ] **Step 2: Fijar Node/pnpm y ESM**

Editar `package.json`: `"type": "module"`, `"packageManager": "pnpm@<versión estable actual>"`, `"engines": { "node": ">=22" }`, y `"preinstall": "npx only-allow pnpm"`.

- [ ] **Step 3: Endurecer `tsconfig.json`**

Habilitar (además de `strict`):
```jsonc
"noUncheckedIndexedAccess": true,
"exactOptionalPropertyTypes": true,
"noImplicitOverride": true,
"noPropertyAccessFromIndexSignature": true,
"verbatimModuleSyntax": true,
"isolatedModules": true
```
Configurar alias `@/*` → `src/*` en `tsconfig.json` y `vite.config.ts`.

- [ ] **Step 4: Verificar build y typecheck**

Run: `pnpm build && pnpm exec tsc --noEmit`
Expected: sin errores.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "Scaffold Vite React TS project"
```

### Task 1.2: Configurar vitest + Testing Library + fakes

**Files:**
- Create: `vitest.config.ts`, `src/test/setup.ts`, `src/smoke.test.ts`
- Modify: `package.json` (scripts)

- [ ] **Step 1: Instalar dependencias de test**

```bash
pnpm add -D vitest @testing-library/react @testing-library/jest-dom @testing-library/user-event jsdom fake-indexeddb
```

- [ ] **Step 2: `vitest.config.ts`** con `environment: "jsdom"`, `setupFiles: ["src/test/setup.ts"]`, `globals: true`, y alias `@`.

- [ ] **Step 3: `src/test/setup.ts`**

```ts
import "@testing-library/jest-dom/vitest";
import "fake-indexeddb/auto";
```

- [ ] **Step 4: Test trivial que falla primero**

`src/smoke.test.ts`:
```ts
import { describe, it, expect } from "vitest";
describe("smoke", () => {
  it("suma", () => { expect(1 + 1).toBe(2); });
});
```

- [ ] **Step 5: Añadir scripts y correr**

`package.json`: `"test": "vitest run"`, `"test:watch": "vitest"`, `"typecheck": "tsc --noEmit"`.
Run: `pnpm test`
Expected: PASS (1 test).

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "Add vitest and testing setup"
```

### Task 1.3: Lint y format (oxlint + oxfmt)

**Files:**
- Create: `.oxlintrc.json`
- Modify: `package.json`

- [ ] **Step 1: Instalar**

```bash
pnpm add -D oxlint oxfmt
```
Si `oxfmt` aún no está disponible como paquete en la versión estable actual, fijar el método real (binario descargado o `pnpm dlx`) en el script `format` para que sea reproducible; no dejarlo ambiguo.

- [ ] **Step 2:** `.oxlintrc.json` habilitando plugins `typescript`, `import`, `unicorn`, categorías `correctness`/`suspicious` como error.

- [ ] **Step 3:** scripts `"lint": "oxlint src"`, `"format": "oxfmt src"`.

- [ ] **Step 4: Verificar cero warnings**

Run: `pnpm lint`
Expected: sin errores ni warnings.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "Add oxlint config and lint scripts"
```

---

## Chunk 2: Dominio (lógica pura, TDD)

**Objetivo:** todo el cálculo de negocio, probado sin mocks. Este es el corazón; máxima cobertura de casos borde.

### Task 2.1: Tipos de dominio

**Files:**
- Create: `src/domain/types.ts`

- [ ] **Step 0: Instalar dayjs** — `pnpm add dayjs`.

- [ ] **Step 1: Definir tipos** (sin lógica, sin test propio; los usan los siguientes tests)

```ts
export type ISODateTime = string;   // ISO 8601
export type MonthKey = string;      // "YYYY-MM"

export interface Cliente {
  id: string;
  nombre: string;
  telefono?: string;
  notas?: string;
  activo: boolean;
  creadoEn: ISODateTime;
}

export interface Mascota {
  id: string;
  clienteId: string;
  nombre: string;
  notas?: string;
  activa: boolean;
  creadoEn: ISODateTime;
}

export type TipoMovimiento = "horas_agregadas" | "paseo" | "ajuste";

export interface Movimiento {
  id: string;
  fechaHora: ISODateTime;
  tipo: TipoMovimiento;
  clienteId: string;
  mascotaId?: string;    // solo paseo
  inicio?: ISODateTime;  // solo paseo
  fin?: ISODateTime;     // solo paseo; ausente => activo
  horas: number;         // con signo: +N agregadas, -consumido en paseo, ±N ajuste
  detalle?: string;
  dispositivo?: string;
}

export interface SaldoInicial {
  mes: MonthKey;
  clienteId: string;
  horasIniciales: number;
}

export type EstadoCuenta = "al_dia" | "mora";
```

- [ ] **Step 2: Typecheck y commit**

Run: `pnpm typecheck`
```bash
git add -A && git commit -m "Add domain types"
```

### Task 2.2: Consumo de un paseo (regla mín(transcurrido, tope))

**Files:**
- Create: `src/domain/saldo.ts`, `src/domain/saldo.test.ts`

- [ ] **Step 1: Tests que fallan**

```ts
import { describe, it, expect } from "vitest";
import { consumoPaseo } from "@/domain/saldo";

const t = (iso: string) => iso;

describe("consumoPaseo (tope 1h por defecto)", () => {
  it("paseo de 1h exacta = 1", () => {
    expect(consumoPaseo(t("2026-07-20T10:00:00Z"), t("2026-07-20T11:00:00Z"))).toBe(1);
  });
  it("paseo de 90min se topa en 1", () => {
    expect(consumoPaseo(t("2026-07-20T10:00:00Z"), t("2026-07-20T11:30:00Z"))).toBe(1);
  });
  it("corte a los 30min = 0.5", () => {
    expect(consumoPaseo(t("2026-07-20T10:00:00Z"), t("2026-07-20T10:30:00Z"))).toBe(0.5);
  });
  it("tope configurable", () => {
    expect(consumoPaseo(t("2026-07-20T10:00:00Z"), t("2026-07-20T12:00:00Z"), 1.5)).toBe(1.5);
  });
  it("fin antes de inicio => 0", () => {
    expect(consumoPaseo(t("2026-07-20T11:00:00Z"), t("2026-07-20T10:00:00Z"))).toBe(0);
  });
});
```

- [ ] **Step 2: Correr y ver fallar** — `pnpm test src/domain/saldo.test.ts` → FAIL (no existe `consumoPaseo`).

- [ ] **Step 3: Implementar**

```ts
import type { ISODateTime } from "@/domain/types";

const MS_POR_HORA = 3_600_000;

export function consumoPaseo(
  inicio: ISODateTime,
  fin: ISODateTime,
  topeHoras = 1,
): number {
  const ms = new Date(fin).getTime() - new Date(inicio).getTime();
  if (ms <= 0) return 0;
  const horas = ms / MS_POR_HORA;
  return Math.min(horas, topeHoras);
}
```

- [ ] **Step 4: Correr** — Expected: PASS.
- [ ] **Step 5: Commit** — `git commit -am "Add walk consumption rule"`.

### Task 2.3: Saldo y estado del cliente

**Files:**
- Modify: `src/domain/saldo.ts`, `src/domain/saldo.test.ts`

- [ ] **Step 1: Tests que fallan**

```ts
import { saldoCliente, estadoCuenta } from "@/domain/saldo";
import type { Movimiento } from "@/domain/types";

const mov = (p: Partial<Movimiento>): Movimiento => ({
  id: crypto.randomUUID(), fechaHora: "2026-07-05T10:00:00Z",
  tipo: "ajuste", clienteId: "c1", horas: 0, ...p,
});

describe("saldoCliente", () => {
  it("saldo = inicial + suma de movimientos", () => {
    const movs = [mov({ tipo: "horas_agregadas", horas: 30 }), mov({ tipo: "paseo", horas: -1 })];
    expect(saldoCliente(0, movs)).toBe(29);
  });
  it("respeta saldo inicial", () => {
    expect(saldoCliente(5, [mov({ tipo: "paseo", horas: -2 })])).toBe(3);
  });
});

describe("estadoCuenta", () => {
  it("negativo => mora", () => { expect(estadoCuenta(-0.5)).toBe("mora"); });
  it("cero o positivo => al_dia", () => {
    expect(estadoCuenta(0)).toBe("al_dia");
    expect(estadoCuenta(3)).toBe("al_dia");
  });
});
```

- [ ] **Step 2: Ver fallar.**
- [ ] **Step 3: Implementar**

```ts
import type { EstadoCuenta, Movimiento } from "@/domain/types";

export function saldoCliente(horasIniciales: number, movimientos: Movimiento[]): number {
  return movimientos.reduce((acc, m) => acc + m.horas, horasIniciales);
}

export function estadoCuenta(saldo: number): EstadoCuenta {
  return saldo < 0 ? "mora" : "al_dia";
}
```

- [ ] **Step 4: Correr → PASS. Step 5: Commit** — `"Add client balance and status"`.

### Task 2.4: Helpers de paseos activos

**Files:**
- Create: `src/domain/paseos.ts`, `src/domain/paseos.test.ts`

- [ ] **Step 1: Tests que fallan** — cubrir: `esPaseoActivo` (tipo paseo, con inicio, sin fin), `paseosActivos(movs)` filtra activos, y que no se permita segundo paseo activo de la misma mascota (`tienePaseoActivo(movs, mascotaId)`).

```ts
import { describe, it, expect } from "vitest";
import { esPaseoActivo, paseosActivos, tienePaseoActivo } from "@/domain/paseos";
import type { Movimiento } from "@/domain/types";
// ...builder mov como antes...
```

- [ ] **Step 2: Ver fallar.**
- [ ] **Step 3: Implementar** funciones puras.

```ts
import type { Movimiento } from "@/domain/types";

export function esPaseoActivo(m: Movimiento): boolean {
  return m.tipo === "paseo" && !!m.inicio && !m.fin;
}
export function paseosActivos(movs: Movimiento[]): Movimiento[] {
  return movs.filter(esPaseoActivo);
}
export function tienePaseoActivo(movs: Movimiento[], mascotaId: string): boolean {
  return paseosActivos(movs).some((m) => m.mascotaId === mascotaId);
}
```

- [ ] **Step 4: PASS. Step 5: Commit** — `"Add active-walk helpers"`.

### Task 2.5: Cierre mensual (arrastre de saldos, puro)

> El cierre **anual** (crear `DogWalks_YYYY`, copiar Clientes/Mascotas) es I/O y vive en Task 5.3; aquí solo la aritmética pura de arrastre.

**Files:**
- Create: `src/domain/cierre.ts`, `src/domain/cierre.test.ts`

- [ ] **Step 1: Tests que fallan** — firmas fijas (mes primero):
  - `mesDe(fechaHora: ISODateTime): MonthKey` → "YYYY-MM".
  - `saldosCierre(mes, saldosIniciales, movimientos): Map<clienteId, number>` — filtra `saldosIniciales`/`movimientos` por `mes` internamente; incluye clientes que solo tienen saldo inicial y clientes que solo tienen movimientos.
  - **Meses saltados:** `saldoInicialVigente(clienteId, saldosIniciales, movimientos, mesObjetivo): number` toma el saldo inicial del último mes disponible ≤ objetivo y pliega los movimientos de los meses intermedios; si no hay ninguno, parte de 0.

```ts
import { describe, it, expect } from "vitest";
import { mesDe, saldosCierre, saldoInicialVigente } from "@/domain/cierre";
// builder `mov` como en tasks previas

it("mesDe extrae YYYY-MM", () => {
  expect(mesDe("2026-07-20T10:00:00Z")).toBe("2026-07");
});

it("saldo de cierre = inicial + movimientos del mes por cliente", () => {
  const iniciales = [{ mes: "2026-07", clienteId: "c1", horasIniciales: 5 }];
  const movs = [
    mov({ clienteId: "c1", tipo: "paseo", horas: -2, fechaHora: "2026-07-05T10:00:00Z" }),
    mov({ clienteId: "c2", tipo: "horas_agregadas", horas: 10, fechaHora: "2026-07-06T10:00:00Z" }),
  ];
  const cierre = saldosCierre("2026-07", iniciales, movs);
  expect(cierre.get("c1")).toBe(3);
  expect(cierre.get("c2")).toBe(10);
});

it("meses saltados: usa último inicial disponible y pliega intermedios", () => {
  // inicial en 2026-05; movimientos en 2026-05 y 2026-06; objetivo 2026-07 (sin fila propia)
  const iniciales = [{ mes: "2026-05", clienteId: "c1", horasIniciales: 10 }];
  const movs = [
    mov({ clienteId: "c1", tipo: "paseo", horas: -1, fechaHora: "2026-05-10T10:00:00Z" }),
    mov({ clienteId: "c1", tipo: "paseo", horas: -3, fechaHora: "2026-06-10T10:00:00Z" }),
  ];
  // 10 - 1 - 3 = 6
  expect(saldoInicialVigente("c1", iniciales, movs, "2026-07")).toBe(6);
});

it("sin datos previos parte de 0", () => {
  expect(saldoInicialVigente("cX", [], [], "2026-07")).toBe(0);
});
```

- [ ] **Step 2: Ver fallar.**
- [ ] **Step 3: Implementar** funciones puras (sin I/O; escribir filas/crear tabs es de `sync`/`sheetsClient`). Reusar `mesDe` para agrupar por mes.
- [ ] **Step 4: PASS. Step 5: Commit** — `"Add monthly close calculations"`.

### Task 2.6: Snapshot público del cliente (proyección pura)

**Files:**
- Modify: `src/domain/saldo.ts` (junto a `estadoCuenta`, que reusa), `src/domain/saldo.test.ts`

- [ ] **Step 1: Test que falla** — `construirSnapshot(cliente, saldo, movimientosRecientes, ahora)` → objeto `{ nombre, saldoHoras, estado, movimientosRecientes, actualizadoEn }`, recientes limitados a N (ej. 10) y ordenados desc.
- [ ] **Step 2–4: Ver fallar → implementar → PASS.**
- [ ] **Step 5: Commit** — `"Add public client snapshot projection"`.

---

## Chunk 3: Persistencia local (localStore + outbox)

**Objetivo:** caché offline en IndexedDB, paseos activos en localStorage, cursor de lectura, y cola de operaciones con orden y dedupe. Tests con `fake-indexeddb`.

### Task 3.1: localStore (IndexedDB con `idb`)

**Files:**
- Create: `src/store/localStore.ts`, `src/store/localStore.test.ts`

- [ ] **Step 1: Instalar** — `pnpm add idb`.
- [ ] **Step 2: Tests que fallan** — abrir DB, `put/get` de clientes/mascotas/movimientos; `getReadCursor/setReadCursor`; `getActiveWalks/setActiveWalk/clearActiveWalk` (localStorage). Verificar persistencia entre "reaperturas" (recrear instancia con misma fake DB).

```ts
import { describe, it, expect, beforeEach } from "vitest";
import { LocalStore } from "@/store/localStore";
// fake-indexeddb ya cargado en setup
```

- [ ] **Step 3: Implementar** `LocalStore` con object stores: `clientes`, `mascotas`, `movimientos` (keyPath `id`; índice `movimientos.by_mes` sobre campo derivado `mes`, calculado al escribir con `domain/cierre.mesDe(fechaHora)` — no parsear el mes ad-hoc en el store), y meta (`cursor`). Paseos activos y cursor espejados en `localStorage` (clave namespaced) para recuperación instantánea.
- [ ] **Step 4: PASS. Step 5: Commit** — `"Add IndexedDB local store"`.

### Task 3.2: outbox (cola de operaciones)

**Files:**
- Create: `src/store/outbox.ts`, `src/store/outbox.test.ts`
- Modify: `src/domain/types.ts` (tipo `Operacion`)

- [ ] **Step 1: Añadir tipo `Operacion`** en `types.ts`:

```ts
export type Operacion =
  | { id: string; tipo: "crear_cliente"; payload: Cliente }
  | { id: string; tipo: "actualizar_cliente"; payload: Cliente }
  | { id: string; tipo: "crear_mascota"; payload: Mascota }
  | { id: string; tipo: "actualizar_mascota"; payload: Mascota }
  | { id: string; tipo: "agregar_movimiento"; payload: Movimiento }
  | { id: string; tipo: "actualizar_movimiento"; payload: Movimiento };
```

- [ ] **Step 2: Tests que fallan** — `enqueue` persiste; `pending()` devuelve en orden FIFO; **dedupe por `id` de operación** (no re-encolar el mismo id); **negativo:** dos operaciones con `id` distinto pero mismo payload **ambas permanecen** en cola (no hay dedupe por contenido); `markSynced(id)` remueve; sobrevive reapertura.
- [ ] **Step 3: Implementar** `Outbox` sobre un object store `outbox` (keyPath `id`, con campo `orden` autoincremental para FIFO).
- [ ] **Step 4: PASS. Step 5: Commit** — `"Add persistent outbox queue"`.

---

## Chunk 4: Integración con Google (auth, sheetsClient, driveShare)

**Objetivo:** OAuth en el navegador y acceso REST a Sheets/Drive. Tests mockeando `fetch` y el token; sin llamadas reales.

### Task 4.1: config y mapeo de filas

**Files:**
- Create: `src/config.ts`, `src/google/rowMapping.ts`, `src/google/rowMapping.test.ts`

- [ ] **Step 1: `config.ts`** — constantes: `SCOPES = "https://www.googleapis.com/auth/drive.file"`, nombre de carpeta `DogWalks`, prefijos `DogWalks_<año>`, nombres de tabs (`Clientes`, `Mascotas`, `Saldos_Iniciales`, `Movimientos_<YYYY_MM>`), y encabezados de columnas por tab.
- [ ] **Step 2: Tests que fallan** — `filaAMovimiento(row)` / `movimientoAFila(m)` ida y vuelta (round-trip) para cada tipo; tolerancia a filas inválidas (`filaAMovimiento` devuelve `null` y no lanza). Igual para Cliente y Mascota.
- [ ] **Step 3: Implementar** funciones puras de (de)serialización según encabezados de `config.ts`.
- [ ] **Step 4: PASS. Step 5: Commit** — `"Add Sheets row mapping"`.

### Task 4.2: auth (Google Identity Services)

**Files:**
- Create: `src/google/auth.ts`, `src/google/auth.test.ts`, `.env.example`

- [ ] **Step 1: `.env.example`** — `VITE_GOOGLE_CLIENT_ID=`.
- [ ] **Step 2: Tests que fallan** — `getToken()` devuelve el token cacheado si vigente; solicita uno nuevo si expiró; `onExpiry` callback. El SDK de GIS se inyecta/mockea (adaptador fino `tokenClientFactory`).
- [ ] **Step 3: Implementar** `auth.ts`: carga GIS, `signIn()`, `getToken()`, `signOut()`, manejo de expiración. Aislar el SDK tras una interfaz para testear.
- [ ] **Step 4: PASS. Step 5: Commit** — `"Add Google OAuth token client"`.

### Task 4.3: sheetsClient (REST Sheets + Drive metadata)

**Files:**
- Create: `src/google/sheetsClient.ts`, `src/google/sheetsClient.test.ts`

- [ ] **Step 1: Tests que fallan** (mock global `fetch`):
  - `ensureWorkspace(año)`: si no existe el spreadsheet del año en la carpeta, lo crea con los tabs base; si existe, lo reutiliza (verificar llamadas correctas por URL/método/body).
  - `appendRows(tab, rows)`, `updateRow(tab, rowIndex, values)`, `readTab(tab)`.
  - `getModifiedTime(fileId)` (Drive files.get, campo `modifiedTime`).
- [ ] **Step 2: Ver fallar.**
- [ ] **Step 3: Implementar** con `fetch` + bearer token de `auth`, endpoints Sheets v4 y Drive v3. Manejo de errores: lanzar con contexto (operación, status, cuerpo).
- [ ] **Step 4: PASS. Step 5: Commit** — `"Add Sheets/Drive REST client"`.

### Task 4.4: driveShare (carpeta + snapshot público)

**Files:**
- Create: `src/google/driveShare.ts`, `src/google/driveShare.test.ts`

- [ ] **Step 1: Tests que fallan** (mock `fetch`):
  - `ensureFolder()` crea/localiza carpeta `DogWalks` y devuelve `folderId`.
  - `upsertClientSnapshot(clienteId, data)` crea o actualiza `client-<id>.json` en la carpeta y lo comparte como "anyone with link: reader".
  - `getShareLink(clienteId)` resuelve internamente el `fileId` del `client-<clienteId>.json` y devuelve la URL pública a la ruta `/cliente/<fileId>` de la app (el link lleva el **fileId**, consistente con la ruta `/cliente/:fileId` de Tasks 6.3/6.8).
- [ ] **Step 2–4: Ver fallar → implementar → PASS.**
- [ ] **Step 5: Commit** — `"Add Drive folder and public client snapshot"`.

---

## Chunk 5: Orquestación de sincronización

**Objetivo:** unir todo: refresco incremental (lectura) y push del outbox (escritura), con la política del spec.

### Task 5.1: sync — push del outbox

**Files:**
- Create: `src/sync/sync.ts`, `src/sync/sync.test.ts`

- [ ] **Step 1: Tests que fallan** (mock de `sheetsClient`, `driveShare`, `outbox`, `localStore`):
  - `pushPending()` envía operaciones **en orden**, mapeando cada `Operacion` a llamadas de `sheetsClient` (append/update).
  - Tras aplicar un movimiento que afecta a un cliente con link, regenera su snapshot público.
  - Falla de red en una operación → se detiene, conserva las restantes en cola, no marca como synced.
- [ ] **Step 2: Ver fallar.**
- [ ] **Step 3: Implementar** `pushPending()`.
- [ ] **Step 4: PASS. Step 5: Commit** — `"Add outbox push in sync"`.

### Task 5.2: sync — refresco incremental (lectura)

**Files:**
- Modify: `src/sync/sync.ts`, `src/sync/sync.test.ts`

- [ ] **Step 1: Tests que fallan**:
  - `refresh()` consulta `getModifiedTime`; si no cambió desde el último visto → no lee tabs (verificar que NO se llamó `readTab`).
  - Si cambió → lee `Clientes`/`Mascotas` completas y solo filas nuevas del mes actual (usa y avanza el cursor); actualiza `localStore` sin duplicar.
- [ ] **Step 2–4: Ver fallar → implementar → PASS.**
- [ ] **Step 5: Commit** — `"Add incremental refresh in sync"`.

### Task 5.3: sync — cierre mensual/anual y arranque de workspace

**Files:**
- Modify: `src/sync/sync.ts`, `src/sync/sync.test.ts`

- [ ] **Step 1: Tests que fallan**:
  - `ensurePeriodo(ahora)`: crea `Movimientos_YYYY_MM` si falta y escribe `Saldos_Iniciales` del mes usando `domain/cierre`.
  - Año nuevo: crea `DogWalks_<año>` copiando `Clientes`/`Mascotas` y saldos de cierre como iniciales.
  - Degradación con gracia si se saltaron meses/años (usa `saldoInicialVigente`).
- [ ] **Step 2–4: Ver fallar → implementar → PASS.**
- [ ] **Step 5: Commit** — `"Add period rollover in sync"`.

---

## Chunk 6: Estado de app, hooks y UI

**Objetivo:** contexto de estado en memoria derivado de `localStore`, hook de cronómetros con recuperación, y pantallas. Estilo con `@frontend-design`; mobile-first.

### Task 6.1: AppState (contexto + acciones)

**Files:**
- Create: `src/app/AppState.tsx`, `src/app/AppState.test.tsx`

- [ ] **Step 1: Tests que fallan** — el provider expone estado (clientes, mascotas, movimientos del mes, saldos derivados) y acciones que: (a) aplican al instante en `localStore`, (b) encolan en `outbox`. Ej: `agregarCliente`, `agregarMascota`, `agregarHoras`, `iniciarPaseo`, `terminarPaseo(consumidoEditable)`. Verificar que `iniciarPaseo` rechaza segundo paseo activo de la misma mascota (usa `domain/paseos`).
- [ ] **Step 1b: Test de triggers de refresco** — el provider llama `sync.refresh()` al montar y ante `visibilitychange`/`focus` (simular eventos), y **no** hace sondeo periódico (verificar que no hay timers). Cubre la política de lectura del spec §7.
- [ ] **Step 2: Ver fallar.**
- [ ] **Step 3: Implementar** contexto con reducer; las acciones generan `Movimiento`/`Operacion` con `crypto.randomUUID()` y reloj inyectados.
- [ ] **Step 4: PASS. Step 5: Commit** — `"Add app state context and actions"`.

### Task 6.2: useActiveWalks (cronómetros + recuperación)

**Files:**
- Create: `src/app/useActiveWalks.ts`, `src/app/useActiveWalks.test.tsx`

- [ ] **Step 1: Tests que fallan**:
  - Al montar, reconstruye paseos activos desde `localStore`/`localStorage` (filas sin `fin`) y el cronómetro refleja el tiempo transcurrido desde `inicio` (reloj inyectado).
  - Simular "recarga": nueva instancia con el mismo storage → el paseo sigue activo.
- [ ] **Step 2–4: Ver fallar → implementar → PASS.**
- [ ] **Step 5: Commit** — `"Add active walks hook with recovery"`.

### Task 6.3: Router, App shell e indicador de sync

**Files:**
- Create: `src/App.tsx` (rutas), `src/ui/components/SyncIndicator.tsx`, `+ tests`
- Modify: `src/main.tsx`

- [ ] **Step 1: Instalar** — `pnpm add react-router-dom`.
- [ ] **Step 2: Test que falla** — `SyncIndicator` muestra estado correcto (`sincronizado` / `N pendientes` / `sin conexión` / `error`) según props; rutas definidas incluyen `/`, `/clientes`, `/clientes/:id`, `/balance`, `/ajustes`, `/cliente/:fileId` (pública, sin login).
- [ ] **Step 3: Implementar** router y componente.
- [ ] **Step 4: PASS. Step 5: Commit** — `"Add router shell and sync indicator"`.

### Task 6.4: LoginScreen

**Files:**
- Create: `src/ui/LoginScreen.tsx`, `src/ui/LoginScreen.test.tsx`

- [ ] **Step 1: Test que falla** — muestra botón "Iniciar sesión con Google"; al hacer click llama `auth.signIn()` (mock); tras autenticar, dispara `ensureWorkspace`/`ensureFolder` y navega a `/`.
- [ ] **Step 2–4: Ver fallar → implementar → PASS.**
- [ ] **Step 5: Commit** — `"Add login screen"`.

### Task 6.5: PaseosScreen (pantalla principal)

**Files:**
- Create: `src/ui/PaseosScreen.tsx`, `src/ui/PaseosScreen.test.tsx`

- [ ] **Step 1: Tests que fallan**:
  - Sección "En paseo ahora" lista paseos activos con cronómetro y botón **Terminar**.
  - Lista de perros (por cliente) con botón **Iniciar**; al iniciar aparece en "En paseo ahora".
  - **Terminar** abre modal con consumo sugerido (`consumoPaseo`) editable; al confirmar, descuenta y sale de activos.
  - No permite iniciar dos veces el mismo perro.
- [ ] **Step 2: Ver fallar.**
- [ ] **Step 3: Implementar** con `AppState` + `useActiveWalks`. Estilo mobile-first (`@frontend-design`, botones grandes).
- [ ] **Step 4: PASS. Step 5: Commit** — `"Add walks main screen"`.

### Task 6.6: Clientes, Detalle y Agregar horas

**Files:**
- Create: `src/ui/ClientesScreen.tsx`, `src/ui/ClienteDetalleScreen.tsx`, `src/ui/AgregarHorasScreen.tsx`, `+ tests`

- [ ] **Step 1: Tests que fallan**:
  - `ClientesScreen`: lista con nombre + estado (🟢/🔴) y saldo; crear cliente/perro.
  - `ClienteDetalleScreen`: saldo, perros, movimientos del mes, botones (Agregar horas, Compartir link, Editar).
  - `AgregarHorasScreen`: formulario horas + nota → `agregarHoras`.
  - "Compartir link": llama `driveShare.getShareLink` (mock) y copia al portapapeles.
- [ ] **Step 2–4: Ver fallar → implementar → PASS.** (commits por pantalla)
- [ ] **Step 5: Commits** — `"Add clients list"`, `"Add client detail"`, `"Add add-hours screen"`.

### Task 6.7: Balance general y Ajustes

**Files:**
- Create: `src/ui/BalanceScreen.tsx`, `src/ui/AjustesScreen.tsx`, `+ tests`

- [ ] **Step 1: Tests que fallan**:
  - `BalanceScreen`: totales del mes (horas vendidas/consumidas/pendientes) y lista de clientes en mora.
  - `AjustesScreen`: tope de paseo (default 60min) persistido; estado de sync; cerrar sesión; enlace para abrir el Sheet.
- [ ] **Step 2–4: Ver fallar → implementar → PASS.**
- [ ] **Step 5: Commits** — `"Add balance screen"`, `"Add settings screen"`.

### Task 6.8: ClientePublicoScreen (vista pública sin login)

**Files:**
- Create: `src/ui/ClientePublicoScreen.tsx`, `src/ui/ClientePublicoScreen.test.tsx`

- [ ] **Step 1: Tests que fallan** — ruta `/cliente/:fileId` **no** requiere login; lee el JSON público (fetch mock) y muestra saldo, estado y movimientos recientes + "actualizado el…". Maneja archivo inexistente/borrado con mensaje claro.
- [ ] **Step 2–4: Ver fallar → implementar → PASS.**
- [ ] **Step 5: Commit** — `"Add public client view"`.

---

## Chunk 7: PWA y deploy en Cloudflare

**Objetivo:** instalable/offline y desplegable en Cloudflare como `nathanredblur.dev`.

> **Límite de ejecución autónoma:** se implementa y verifica **todo** hasta dejar la app lista y el `wrangler.jsonc` escrito, pero **NO se ejecuta `wrangler deploy`**. El deploy real (y el login OAuth con credenciales de Google Cloud) los hace el usuario tras confirmar que todo funciona. Task 7.2 Step 4 (preview) es opcional y solo si no requiere credenciales.

### Task 7.1: PWA (manifest + service worker)

**Files:**
- Modify: `vite.config.ts`, `index.html`
- Create: iconos en `public/`

- [ ] **Step 1: Instalar** — `pnpm add -D vite-plugin-pwa`.
- [ ] **Step 2: Configurar** `VitePWA` con `registerType: "autoUpdate"`, manifest (nombre, iconos, `display: standalone`, `theme_color`), y precache del app shell. Excluir de cache las rutas de API de Google.
- [ ] **Step 3: Verificar build genera SW**

Run: `pnpm build`
Expected: `dist/sw.js` y `manifest.webmanifest` presentes.

- [ ] **Step 4: Commit** — `"Add PWA manifest and service worker"`.

### Task 7.2: Deploy Cloudflare (wrangler)

**Files:**
- Create: `wrangler.jsonc`
- Modify: `package.json`

- [ ] **Step 1: Instalar** — `pnpm add -D wrangler`.
- [ ] **Step 2: `wrangler.jsonc`** (patrón de `nathanredblur.dev`, SPA):

```jsonc
{
  "name": "dogwalks-tracker",
  "compatibility_date": "<fecha estable actual>",
  "assets": {
    "binding": "ASSETS",
    "directory": "./dist",
    "not_found_handling": "single-page-application"
  },
  "observability": { "enabled": true }
}
```

- [ ] **Step 3: Scripts** — `"cloudflare:preview": "wrangler dev"`, `"cloudflare:deploy": "pnpm build && wrangler deploy"`.
- [ ] **Step 4: Verificar preview local**

Run: `pnpm build && pnpm cloudflare:preview`
Expected: sirve `dist/` y las rutas SPA resuelven a `index.html`.

- [ ] **Step 5: Commit** — `"Add Cloudflare wrangler deploy config"`.

### Task 7.3: Documentar setup de Google Cloud

**Files:**
- Create: `README.md` (sección "Configuración de Google")

- [ ] **Step 1:** Documentar: crear proyecto en Google Cloud, habilitar Sheets API y Drive API, crear OAuth Client ID (orígenes: Cloudflare + `localhost`), poner `VITE_GOOGLE_CLIENT_ID` en `.env`.
- [ ] **Step 2: Commit** — `"Document Google Cloud setup"`.

---

## Verificación final (antes de dar por terminado)

- [ ] `pnpm test` — toda la suite en verde.
- [ ] `pnpm typecheck` — sin errores.
- [ ] `pnpm lint` — cero warnings.
- [ ] `pnpm build` — build limpio con SW/manifest.
- [ ] Prueba manual del flujo crítico (usar skill `@verify`/`@run`): login → crear cliente y perro → agregar horas → iniciar/terminar paseo → recargar con paseo activo → ver saldo → generar y abrir link público.
