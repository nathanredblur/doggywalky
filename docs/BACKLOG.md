# Backlog — DogWalks Tracker

Tareas pendientes anotadas el 2026-07-20 tras la primera prueba en vivo del MVP.
Rama de trabajo: `feature/mvp`.

## 🐞 Bugs

- [ ] **La tabla `Movimientos` no tiene encabezados.**
  Se agregó la escritura del encabezado al crear el tab (commit `0ac53f7`), pero ese
  código corre solo dentro de `ensurePeriodo()`, que se invoca al **iniciar sesión**.
  Caso no cubierto: si el tab se borra/recrea sin volver a iniciar sesión, queda sin
  encabezado. Arreglo propuesto: asegurar el encabezado también antes de cualquier
  `append` de movimiento (o correr `ensurePeriodo`/`ensureTab`+header en `refresh`).
  Verificar con hoja limpia + re-login.

- [ ] **Paseo fantasma de "0 horas" al inicio de la tabla.**
  Tras recrear el tab quedaron los 3 paseos reales (1h, 0.5h, 0.5h) pero apareció un
  paseo de 0 h al principio sin explicación. Hipótesis a investigar: fila de encabezado
  mal parseada como movimiento, un `iniciarPaseo` terminado en 0, o artefacto de append
  desalineado. Reproducir partiendo de una hoja limpia.

- [ ] **La app muestra horas pagadas del cliente que NO están en el Sheet.**
  Divergencia entre la caché local (IndexedDB) y el Sheet: el movimiento
  `horas_agregadas` quedó guardado en local (optimista) pero no se escribió/leyó bien
  del Sheet por el bug de alineación de columnas. Tras recrear la hoja limpia, validar
  la reconciliación. Considerar una acción para **reconstruir la caché local desde el
  Sheet** (o limpiarla) cuando diverjan.

- [ ] **"Compartir link" no hace nada.**
  Revisar `handleShare` en `src/App.tsx` (`upsertClientSnapshot` → `getShareLink` →
  `navigator.clipboard.writeText`). Posibles causas: error silencioso, `clipboard` no
  disponible fuera de contexto seguro, o el snapshot público no se crea. Añadir
  feedback visible (toast/estado) y manejo de errores.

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

## 🎨 Diseño / UX

- [ ] **Migrar el diseño a Tailwind** y usar una skill de diseño (p. ej. `frontend-design`
  / `ui-polish`) para mejorar la UI.

- [ ] **Animaciones y microinteracciones** con algún framework (p. ej. Motion/Framer
  Motion).

---

## Estado del MVP a la fecha

- 284 tests en verde; `build`/`lint`/`typecheck` limpios.
- Login con Google funcionando (requiere agregar la cuenta como *test user* en la
  pantalla de consentimiento OAuth — ver README §3b).
- Deploy a Cloudflare pendiente (paso manual del mantenedor).
