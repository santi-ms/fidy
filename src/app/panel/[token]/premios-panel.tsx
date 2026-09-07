/**
 * Los premios, en el panel del comercio.
 *
 * Es un componente de servidor: no tiene un solo botón. Lo que se hace acá es
 * leer, y las entregas se registran en el mostrador con el cliente adelante, no
 * desde una lista a la noche. Un botón de "marcar entregado" en el panel sería
 * una invitación a poner al día el registro de memoria, que es exactamente el
 * problema que este libro vino a resolver.
 *
 * El número que más dice no es cuántos premios se entregaron: es **cuánto
 * tardan en retirarlos**. Un premio que tarda tres semanas en cobrarse no trajo
 * a nadie de vuelta, sólo acompañó una visita que iba a pasar igual. Si el
 * promedio se dispara, el premio está mal calibrado y el comercio necesita
 * verlo sin que nadie se lo explique.
 */

import type { Premio, ResumenPremios } from "@/lib/premios";
import { NOMBRE_BENEFICIO } from "@/lib/premios";
import type { ProgramType } from "@/lib/db";

const PESOS = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 0,
});

const FECHA = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "short",
  timeZone: "America/Argentina/Buenos_Aires",
});

function diasDesde(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));
}

export function PremiosPanel({
  resumen,
  pendientes,
  entregados,
  enCaptura,
  tipo,
}: {
  resumen: ResumenPremios;
  pendientes: Premio[];
  entregados: Premio[];
  /** Oculta los nombres cuando se saca una captura de pantalla. */
  enCaptura: boolean;
  tipo: ProgramType;
}) {
  // Sólo en sellos hay algo que quede esperando. En los otros cinco el
  // beneficio se usa en la misma venta, así que la columna de pendientes no
  // significa nada y mostrar un cero permanente sería ruido.
  const hayEspera = tipo === "stamps";
  const nombre = (n: string) => (enCaptura ? `${n.split(" ")[0]} ${"•".repeat(4)}` : n);

  return (
    <section style={{ marginBottom: 32 }}>
      <h2 style={{ fontSize: 18, marginBottom: 4 }}>Premios</h2>
      <p className="small muted" style={{ margin: "0 0 16px" }}>
        {hayEspera
          ? "Quién ganó, quién ya se lo llevó y quién lo está esperando."
          : "Todo lo que le diste a tus clientes, y cuánto te costó."}
      </p>

      <div className="premios-cifras">
        {hayEspera && (
          <div
            className={pendientes.length > 0 ? "premios-cifra premios-cifra-viva" : "premios-cifra"}
          >
            <b>{resumen.pendientes}</b>
            <span>sin retirar</span>
          </div>
        )}
        <div className="premios-cifra">
          <b>{resumen.entregados}</b>
          <span>entregados</span>
        </div>
        {/* Cuánto regaló. Es la pregunta que ningún panel contestaba, y en
            descuento y cashback es la única que importa: ahí no se entregan
            cosas, se resigna margen. */}
        {resumen.regalado30 > 0 && (
          <div className="premios-cifra">
            <b>{PESOS.format(Math.round(resumen.regalado30))}</b>
            <span>regalado en 30 días</span>
          </div>
        )}
        {hayEspera && (
          <div className="premios-cifra">
            <b>
              {resumen.demoraDias === null
                ? "—"
                : resumen.demoraDias < 1
                  ? "el día"
                  : `${String(resumen.demoraDias).replace(".", ",")} d`}
            </b>
            <span>{resumen.demoraDias === null ? "sin datos aún" : "tardan en retirarlo"}</span>
          </div>
        )}
      </div>

      {resumen.historicos > 0 && (
        <p className="small muted" style={{ marginBottom: 16 }}>
          Además hay <b>{resumen.historicos}</b> premios otorgados antes de que
          existiera este registro. No tienen fecha de entrega porque en ese
          momento no se guardaba.
        </p>
      )}

      {hayEspera && pendientes.length > 0 ? (
        <div className="card" style={{ padding: 0, overflow: "hidden", marginBottom: 16 }}>
          <table className="tabla">
            <thead>
              <tr>
                <th>Cliente</th>
                <th>Se ganó</th>
                <th>Qué se lleva</th>
              </tr>
            </thead>
            <tbody>
              {pendientes.map((p) => {
                const d = diasDesde(p.earned_at);
                return (
                  <tr key={p.id}>
                    <td>
                      {nombre(p.cliente)}
                      <span className="sub mono">{p.serial}</span>
                    </td>
                    <td>
                      {FECHA.format(new Date(p.earned_at))}
                      <span className="sub">
                        {d === 0 ? "hoy" : d === 1 ? "hace 1 día" : `hace ${d} días`}
                      </span>
                    </td>
                    <td>{p.reward_text}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : hayEspera ? (
        <p className="small muted" style={{ marginBottom: 16 }}>
          No hay premios esperando. Cuando un cliente complete su tarjeta va a
          aparecer acá hasta que se lo entregues desde el mostrador.
        </p>
      ) : null}

      {entregados.length > 0 && (
        <details open={!hayEspera}>
          <summary className="small muted" style={{ cursor: "pointer" }}>
            {hayEspera ? "Los últimos entregados" : "Lo último que entregaste"}
          </summary>
          <div className="card" style={{ padding: 0, overflow: "hidden", marginTop: 10 }}>
            <table className="tabla">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Qué</th>
                  <th>{hayEspera ? "Quién" : "Cuánto"}</th>
                </tr>
              </thead>
              <tbody>
                {entregados.map((p) => (
                  <tr key={p.id}>
                    <td>{nombre(p.cliente)}</td>
                    <td>
                      {p.reward_text}
                      <span className="sub">
                        {NOMBRE_BENEFICIO[p.kind] ?? p.kind} ·{" "}
                        {p.delivered_at ? FECHA.format(new Date(p.delivered_at)) : "—"}
                      </span>
                    </td>
                    <td>
                      {hayEspera
                        ? (p.entregado_por ?? "Sin identificar")
                        : p.value_ars
                          ? PESOS.format(Math.round(p.value_ars))
                          : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}
