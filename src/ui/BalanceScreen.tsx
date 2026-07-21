import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useAppState } from "@/app/AppState";

export function BalanceScreen() {
  const { clientes, movimientosMes, estadoDe, saldoDe } = useAppState();

  const { horasVendidas, horasConsumidas } = useMemo(() => {
    let vendidas = 0;
    let consumidas = 0;
    for (const mov of movimientosMes) {
      if (mov.anulado === true) continue;
      if (mov.tipo === "horas_agregadas") {
        vendidas += mov.horas;
      } else if (mov.tipo === "paseo" && mov.horas < 0) {
        consumidas += Math.abs(mov.horas);
      }
    }
    return { horasVendidas: vendidas, horasConsumidas: consumidas };
  }, [movimientosMes]);

  const pendientes = horasVendidas - horasConsumidas;

  const clientesEnMora = clientes.filter((c) => estadoDe(c.id) === "mora");

  return (
    <main>
      <h1>Balance</h1>

      <section aria-label="Totales del mes">
        <dl>
          <div>
            <dt>Horas vendidas</dt>
            <dd aria-label="horas vendidas">{horasVendidas.toFixed(1)}</dd>
          </div>
          <div>
            <dt>Horas consumidas</dt>
            <dd aria-label="horas consumidas">{horasConsumidas.toFixed(1)}</dd>
          </div>
          <div>
            <dt>Pendientes</dt>
            <dd aria-label="pendientes">{pendientes.toFixed(1)}</dd>
          </div>
        </dl>
      </section>

      {clientesEnMora.length > 0 && (
        <section>
          <h2>Clientes en mora</h2>
          <ul aria-label="en mora">
            {clientesEnMora.map((c) => (
              <li key={c.id}>
                <Link to={`/clientes/${c.id}`}>{c.nombre}</Link>
                {` — ${Math.abs(saldoDe(c.id)).toFixed(1)} h en mora`}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
