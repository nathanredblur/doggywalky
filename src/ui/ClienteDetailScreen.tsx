import { useParams } from "react-router-dom";

export function ClienteDetailScreen() {
  const { id } = useParams<{ id: string }>();
  return <main><h1>Cliente {id}</h1></main>;
}
