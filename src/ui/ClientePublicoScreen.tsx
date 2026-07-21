import { useParams } from "react-router-dom";

// Public route — does NOT require auth or AppState.
// Will show client-facing balance snapshot once implemented.
export function ClientePublicoScreen() {
  const { fileId } = useParams<{ fileId: string }>();
  return (
    <main>
      <h1>Estado de cuenta</h1>
      <p>Cargando información… ({fileId})</p>
    </main>
  );
}
