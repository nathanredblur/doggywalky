import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useAppState } from "@/app/AppState";

const SECTION_HEADER_CLASS =
  "text-xs font-semibold uppercase tracking-wide text-muted";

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

  const clientesEnMora = clientes.filter((c) => c.activo && estadoDe(c.id) === "mora");

  return (
    <div className="mx-auto max-w-[600px] p-4">
      <h1 className="mb-4 text-[22px] font-semibold tracking-tight text-ink">Balance</h1>

      <section aria-label="Totales del mes">
        <dl className="grid grid-cols-3 gap-2">
          <div className="flex flex-col gap-1 rounded-md border border-hairline bg-canvas p-3">
            <dt className="text-[13px] text-muted">Horas vendidas</dt>
            <dd
              aria-label="horas vendidas"
              className="text-xl font-semibold tabular-nums text-ink"
            >
              {horasVendidas.toFixed(1)}
            </dd>
          </div>
          <div className="flex flex-col gap-1 rounded-md border border-hairline bg-canvas p-3">
            <dt className="text-[13px] text-muted">Horas consumidas</dt>
            <dd
              aria-label="horas consumidas"
              className="text-xl font-semibold tabular-nums text-ink"
            >
              {horasConsumidas.toFixed(1)}
            </dd>
          </div>
          <div className="flex flex-col gap-1 rounded-md border border-hairline bg-canvas p-3">
            <dt className="text-[13px] text-muted">Pendientes</dt>
            <dd
              aria-label="pendientes"
              className={`text-xl font-semibold tabular-nums ${
                pendientes < 0 ? "text-mora" : "text-ink"
              }`}
            >
              {pendientes.toFixed(1)}
            </dd>
          </div>
        </dl>
      </section>

      {clientesEnMora.length > 0 && (
        <section className="mt-6">
          <h2 className={SECTION_HEADER_CLASS}>Clientes en mora</h2>
          <ul aria-label="en mora" className="mt-2 flex flex-col gap-2">
            {clientesEnMora.map((c) => (
              <li
                key={c.id}
                className="flex items-center justify-between gap-3 rounded-md
                  border border-hairline bg-canvas px-4 py-3"
              >
                <Link
                  to={`/clientes/${c.id}`}
                  className="text-[15px] font-medium text-ink underline-offset-2 hover:underline"
                >
                  {c.nombre}
                </Link>
                {` — ${Math.abs(saldoDe(c.id)).toFixed(1)} h en mora`}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
