/**
 * El historial de un cliente.
 *
 * Existe para una conversación que pasa en el mostrador y que hasta ahora el
 * panel no podía resolver: "yo tenía nueve sellos". Había listado de clientes y
 * había últimos movimientos del local, pero no había forma de abrir a una
 * persona y ver qué hizo, así que la discusión la ganaba el que hablaba más
 * fuerte.
 *
 * Se dibuja en el servidor, y las fechas se formatean acá y no en el navegador.
 * No es un detalle: `Intl` y `Date.now()` del lado del cliente devuelven cosas
 * distintas en el servidor y en el celular, y eso rompe la hidratación de React.
 * Ya pasó una vez en este panel.
 */

import Link from "next/link";
import { formatPhoneAr } from "@/lib/ids";
import { movimientoTexto } from "@/lib/movimientos";
import type { HistorialDeCliente } from "@/lib/db-panel";
import type { ProgramType } from "@/lib/db";

/** La zona va escrita: el servidor corre en UTC. */
const FECHA = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "America/Argentina/Buenos_Aires",
});

const FECHA_HORA = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Argentina/Buenos_Aires",
});

const NUM = new Intl.NumberFormat("es-AR");

export function HistorialCliente({
  token,
  cliente,
  tipo,
  sellosNecesarios,
}: {
  token: string;
  cliente: HistorialDeCliente;
  tipo: ProgramType;
  sellosNecesarios: number | null;
}) {
  /** El estado de la tarjeta dicho como lo diría el comercio. */
  const comoVa = (() => {
    switch (tipo) {
      case "stamps":
        return sellosNecesarios
          ? `${cliente.sellos} de ${sellosNecesarios} sellos`
          : `${cliente.sellos} sellos`;
      case "points":
        return `${NUM.format(Math.round(cliente.puntos))} puntos`;
      case "giftcard":
        return `$${NUM.format(Math.round(cliente.saldo))} de saldo`;
      case "membership":
        return `${cliente.premios} consumos usados`;
      case "discount":
      case "cashback":
        return cliente.nivel ? `Nivel ${cliente.nivel}` : "Sin nivel todavía";
      default:
        return "";
    }
  })();

  return (
    <section className="bp-card" style={{ marginBottom: 18 }}>
      <div
        style={{
          display: "flex",
          gap: 12,
          alignItems: "flex-start",
          justifyContent: "space-between",
          flexWrap: "wrap",
          marginBottom: 14,
        }}
      >
        <div>
          <h2 style={{ margin: "0 0 4px", fontSize: 20 }}>{cliente.nombre}</h2>
          <p className="small muted" style={{ margin: 0 }}>
            {cliente.telefono ? formatPhoneAr(cliente.telefono) : "Sin teléfono"} ·
            se sumó el {FECHA.format(new Date(cliente.alta))}
            {cliente.estado !== "active" && " · tarjeta dada de baja"}
          </p>
        </div>
        <Link className="btn btn-ghost" href={`/panel/${token}?vista=clientes`}>
          Volver a la lista
        </Link>
      </div>

      <div
        style={{
          display: "flex",
          gap: 22,
          flexWrap: "wrap",
          padding: "12px 0",
          borderTop: "1px solid var(--linea, #e5e5e5)",
          borderBottom: "1px solid var(--linea, #e5e5e5)",
          marginBottom: 16,
        }}
      >
        <Dato titulo="Cómo va" valor={comoVa} />
        <Dato titulo="Visitas" valor={NUM.format(cliente.visitas)} />
        <Dato titulo="Premios" valor={NUM.format(cliente.premios)} />
        {cliente.gastado > 0 && (
          <Dato titulo="Gastó" valor={`$${NUM.format(Math.round(cliente.gastado))}`} />
        )}
        <Dato
          titulo="Última visita"
          valor={
            cliente.ultima_visita
              ? FECHA.format(new Date(cliente.ultima_visita))
              : "Todavía no vino"
          }
        />
      </div>

      <h3 style={{ fontSize: 15, margin: "0 0 10px" }}>
        Todo lo que hizo
        {cliente.movimientos.length >= 100 && (
          <span className="small muted"> · los últimos 100</span>
        )}
      </h3>

      {cliente.movimientos.length === 0 ? (
        <p className="small muted" style={{ margin: 0 }}>
          Se anotó pero todavía no hizo ninguna compra.
        </p>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Cuándo</th>
                <th>Qué pasó</th>
                <th>Quién lo cargó</th>
              </tr>
            </thead>
            <tbody>
              {cliente.movimientos.map((m, i) => (
                <tr key={`${m.created_at}-${i}`}>
                  <td className="small" style={{ whiteSpace: "nowrap" }}>
                    {FECHA_HORA.format(new Date(m.created_at))}
                  </td>
                  <td>
                    {movimientoTexto(m, tipo)}
                    {m.note && <span className="small muted"> · {m.note}</span>}
                  </td>
                  <td className="small muted">{m.empleado}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Dato({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div>
      <span className="small muted" style={{ display: "block" }}>
        {titulo}
      </span>
      <b>{valor}</b>
    </div>
  );
}
