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

- [ ] **Editar/borrar movimientos manualmente** (tanto `paseo` como `horas_agregadas`).
  Requiere UI + `actualizar_movimiento` (ya existe la op) y una op de borrado (nueva).

- [ ] **Editar perros:** eliminar, cambiar nombre y **agregar notas** que aparezcan en la
  ventana de Paseos. `editarMascota` ya existe en `AppState` pero sin UI.

- [ ] **Acceso rápido a WhatsApp** desde el listado de clientes: botón que abra WhatsApp
  con un texto predeterminado avisando que ya pasará a recoger a los perros
  (`https://wa.me/<telefono>?text=...`).

- [ ] **Editar horas al finalizar el paseo con dos campos: horas y minutos** (en lugar de
  decimales), para que sea cómodo poner "30 minutos" en vez de "0.5".

- [ ] **Vista pública del cliente: mostrar el perro** en los movimientos del mes.

### Mejoras adicionales (tras 2ª prueba en vivo — hacer al final, antes del rediseño)

- [ ] **G1 — Editar paseo siempre resta:** al editar un movimiento `paseo`, las horas
  quedan siempre en negativo (descuento). Alternativa a evaluar: derivar el signo del
  tipo en vez de guardar valores con signo.
- [ ] **G2 — Ordenar movimientos por fecha y hora** (cronológico) en el listado.
- [ ] **G3 — Persistir sesión:** no mostrar login al refrescar si ya se había iniciado
  sesión (re-auth silencioso / detección de sesión válida al montar).
- [ ] **G4 — Balance / clientes en mora:** mostrar cuántas horas en mora tiene cada
  cliente y permitir ir a su página.
- [ ] **G5 — Ocultar paseos en curso** (activos, sin `fin`) del listado de movimientos
  del mes; aparecen al terminar el paseo.

## 🎨 Diseño / UX

- [ ] **Migrar el diseño a Tailwind** y usar una skill de diseño (p. ej. `frontend-design`
  / `ui-polish`) para mejorar la UI.

- [ ] **Animaciones y microinteracciones** con algún framework (p. ej. Motion/Framer
  Motion).

---

## Estado del MVP a la fecha

- 304 tests en verde; `build`/`lint`/`typecheck` limpios.
- Login con Google funcionando (requiere agregar la cuenta como *test user* en la
  pantalla de consentimiento OAuth — ver README §3b).
- Deploy a Cloudflare pendiente (paso manual del mantenedor).
