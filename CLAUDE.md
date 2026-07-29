# DogWalks Tracker

PWA para paseadores de perros (React + Vite + TS). Backend: Google Sheets/Drive del propio usuario, sin servidor.

## Idioma de la interfaz (importante)

Todo el texto visible para el usuario va en **español neutro / colombiano**. El público objetivo está en Colombia (los teléfonos usan el código +57 y las fechas se formatean en `es-CO`).

- **No usar voseo argentino.** Usar la forma "tú", no "vos".
  - Imperativos: "Prueba", "Revisa", "Vuelve a intentar", "Inicia sesión", "Toca", "Habilita", "Libera" — nunca "Probá", "Revisá", "Volvé", "Iniciá", "Tocá", "Habilitá", "Liberá".
  - Presente: "tienes", "quieres", "puedes", "compartes" — nunca "tenés", "querés", "podés", "compartís".
- **Vocabulario neutro**, evitar regionalismos rioplatenses. Ej.: "hoja de cálculo" (no "planilla").
- Las fechas se formatean con `es-CO` desde `src/domain/fecha.ts` (`formatearFecha` / `formatearFechaLarga`).

Al agregar o editar cualquier copy (botones, títulos, mensajes de error, ayuda), revisar que cumpla estas reglas antes de terminar.
