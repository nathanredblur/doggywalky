# Backlog — DogWalks Tracker

Tareas pendientes anotadas el 2026-07-20 tras la primera prueba en vivo del MVP.
Rama de trabajo: `feature/mvp`.

## 🐞 Bugs

- [x] **La tabla `Movimientos` no tiene encabezados.** (commit `83141f7`)
  Causa raíz: la ruta de escritura de movimientos (`applyOp`) hacía `append`/`upsert`
  sin garantizar el encabezado; solo se escribía en `ensurePeriodo()` (al login).
  Arreglo: `ensureMovimientosHeader` asegura tab+encabezado antes de cada escritura de
  movimiento, memoizado por pasada de `pushPending`.

- [x] **Paseo fantasma de "0 horas" al inicio de la tabla.** (commit `83141f7`)
  Era consecuencia directa del bug anterior: sin encabezado, `findRowIndex` (que asume
  fila 0 = encabezado) saltaba la fila del paseo activo en el índice 0, así que
  `terminarPaseo` appendaba un duplicado en vez de actualizar, dejando la fila de 0 h
  huérfana. Al garantizar el encabezado, `findRowIndex` acierta y no hay duplicado.

- [x] **La app muestra horas pagadas del cliente que NO están en el Sheet.**
  (commits `2a03cdd`, `2c763c8`) Divergencia caché↔Sheet. Arreglo: acción manual
  "Reconstruir caché desde el Sheet" en Ajustes (`rebuildFromSheet`: flush del outbox →
  limpiar movimientos locales → resetear cursor → refresh autoritativo). Además se
  corrigió que `rebuildFromSheet` no se coalesciera con un `refresh` ambiental y una
  fuga de la guarda `refreshInFlight` en el early-return.

- [x] **"Compartir link" no hace nada.** (commit `d4e566a`)
  `handleShare` en la UI no daba feedback ni capturaba errores, y el copiado al
  portapapeles ocurría tras las llamadas lentas a Drive (activación de usuario expirada).
  Arreglo: `onShare` devuelve el link; la UI muestra estado (`role=status`/`alert`),
  copia best-effort al portapapeles y siempre muestra el link para copia manual.

## ✨ Funcionalidad

- [x] **Editar/borrar movimientos manualmente** (tanto `paseo` como `horas_agregadas`).
  Requiere UI + `actualizar_movimiento` (ya existe la op) y una op de borrado (nueva).

- [x] **Editar perros:** archivar/reactivar (checkbox Activa), cambiar nombre y **notas**
  que aparecen en la ventana de Paseos. (commit `631434f`)

- [x] **Acceso rápido a WhatsApp** desde el detalle de cliente: botón `wa.me` con texto
  predeterminado; avisa si el número parece incompleto y sugiere +57 (Colombia); el
  input de teléfono lleva placeholder de formato. (commit `57e2b93`)

- [x] **Editar horas al finalizar el paseo con dos campos: horas y minutos**
  (commit `6e194c0`).

- [x] **Vista pública del cliente: mostrar el perro** en los movimientos. (commit `754e836`)

### Mejoras adicionales (tras 2ª prueba en vivo)

- [x] **G1 — Editar paseo siempre resta** (horas negativas en `paseo`). (commit `b5b53e4`)
- [x] **G2 — Ordenar movimientos por fecha y hora** (desc). (commit `b5b53e4`)
- [x] **G3 — Persistir sesión:** re-auth silencioso al montar, sin flash de login.
  (commits `e27a279`, `5e2e474`)
- [x] **G4 — Balance / clientes en mora:** horas en mora + link al cliente. (commit `d47477a`)
- [x] **G5 — Ocultar paseos en curso** del listado de movimientos. (commit `b5b53e4`)

## 🎨 Diseño / UX

- [x] **Migrar el diseño a Tailwind v4** aplicando el sistema tipo Airbnb de `DESIGN.md`
  (tokens de color/tipografía/espaciado/radios) a todas las pantallas + shell.
  (commits `6d8a1c3`, `07e28bf`, `e091a9d`)

- [x] **Animaciones y microinteracciones** con Motion (framer-motion): transiciones de
  ruta, entrada de listas, modal de terminar paseo, feedback de botones; respeta
  `prefers-reduced-motion`. (commit `524f76b`)

---

## Estado del MVP a la fecha

- 379 tests en verde; `build`/`lint`/`typecheck` limpios.
- Login con Google funcionando (requiere agregar la cuenta como *test user* en la
  pantalla de consentimiento OAuth — ver README §3b).
- Deploy a Cloudflare pendiente (paso manual del mantenedor).
