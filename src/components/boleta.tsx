"use client";

/**
 * La boleta del precio, con los tres planes.
 *
 * Sigue siendo un solo objeto y no tres columnas de tarjetas: la comparación en
 * tres columnas obliga a leer veintiún renglones para descubrir qué cambia, y
 * lo que cambia entre el mensual y el anual es una línea. Acá se elige arriba y
 * la boleta se reescribe: el visitante compara contra lo que acaba de ver, que
 * es como compara la gente de verdad.
 */

import { useState } from "react";
import type { Plan, PlanId } from "@/lib/plans";
import { Filete } from "./tinta";

const PESOS = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const pesos = (n: number) => "$" + PESOS.format(Math.round(n));

export function Boleta({
  planes,
  waBase,
  cafes,
  demoSlug,
  autoservicio,
}: {
  planes: Plan[];
  waBase: string;
  /** A cuántos cafés por mes equivale el abono. */
  cafes: number;
  /** Si hay comercio de demostración, el plan gratis arranca sin escribir. */
  demoSlug: string;
  /**
   * Si el alta autoservicio está abierta. Cuando lo está, el plan gratis lleva
   * al formulario en vez de a WhatsApp: un plan gratis que obliga a escribirle
   * a un humano y esperar respuesta no es un plan gratis, es un formulario de
   * contacto con otro nombre. Sigue apagada hasta que Google apruebe el acceso
   * de publicación, porque cada alta crea una clase que no se puede borrar.
   */
  autoservicio: boolean;
}) {
  const [elegido, setElegido] = useState<PlanId>("mensual");
  const p = planes.find((x) => x.id === elegido) ?? planes[1];
  const gratis = p.id === "free";

  const mensaje =
    p.id === "free"
      ? "Hola! Quiero arrancar con el plan gratis de Fidy para mi local."
      : p.id === "anual"
        ? "Hola! Vi el precio en la página y quiero el plan anual para un local."
        : "Hola! Vi el precio en la página y quiero arrancar con un local.";

  return (
    <div className="boleta" id="boleta">
      <div className="boleta-tabs" role="group" aria-label="Elegí un plan">
        {planes.map((x) => (
          <button
            key={x.id}
            type="button"
            aria-pressed={x.id === elegido}
            className={`boleta-tab${x.id === elegido ? " boleta-tab-activa" : ""}`}
            onClick={() => setElegido(x.id)}
          >
            {x.nombre}
          </button>
        ))}
      </div>

      <p className="boleta-encabezado">
        Fidy · {gratis ? "plan de prueba" : `abono ${p.id} por local`}
      </p>

      <p className="boleta-cifra">
        {gratis ? "Gratis" : pesos(p.porMes)}
        <span className="boleta-iva">
          {gratis ? `hasta ${p.tope} clientes` : "por mes · IVA incluido"}
        </span>
      </p>

      <p className="boleta-anual">{p.gancho}</p>

      {p.deUnaVez && (
        <p className="boleta-anual">
          Se paga una vez al año: <b>{pesos(p.deUnaVez)}</b>.
        </p>
      )}

      {!gratis && (
        <p className="boleta-traduccion">
          Como referencia, el abono mensual equivale a unos {cafes} cafés de $3.800.
          No es una promesa de ventas: el resultado depende de tu negocio y sus costos.
        </p>
      )}

      <Filete seed={1} />

      <ul className="renglones">
        {p.incluye.map((t, i) => (
          <li key={t} className={i === 0 ? "renglon-fuerte" : undefined}>
            <span>{t}</span>
            <b>incluido</b>
          </li>
        ))}
        {p.noIncluye.map((t) => (
          <li key={t} className="renglon-fuera">
            <span>{t}</span>
            <b>no</b>
          </li>
        ))}
      </ul>

      <Filete seed={5} />

      {gratis ? (
        <div className="aumento">
          <h3>Qué pasa cuando llegás a {p.tope}</h3>
          <p>
            Nada se rompe. Los clientes que ya tienen tarjeta siguen sumando
            sellos y recibiendo avisos igual que antes; lo único que se frena es
            el alta de clientes nuevos. Nos escribís, pasás al plan pago y en el
            momento se destraba.
          </p>
        </div>
      ) : (
        <div />
      )}

      <a
        className="btn-ember btn-ember-ancho"
        href={
          gratis && autoservicio
            ? "/registro"
            : `${waBase}${encodeURIComponent(mensaje)}`
        }
      >
        {p.cta}
      </a>

      {gratis && demoSlug && (
        <p className="boleta-probar">
          ¿Querés ver primero cómo le queda al cliente?{" "}
          <a href={`/alta/${demoSlug}`}>Hacete una tarjeta de prueba</a> en tu
          propia billetera, sin crear una cuenta de comercio.
        </p>
      )}

      <p className="boleta-salida">
        {gratis
          ? "No pedimos tarjeta de crédito y no vence. Si te sirve, pasás al plan pago cuando se te llene el cupo."
          : p.id === "anual"
            ? "El año se paga por adelantado. Consultá las condiciones de baja antes de contratar. Podés exportar tus datos desde el panel."
            : "Primer mes sin cargo. Si no te sirve, avisás y listo: sin permanencia, y los datos de tus clientes te los mandamos en una planilla el mismo día."}
        {p.id === "anual" && <> <a href="/terminos">Ver condiciones</a>.</>}
      </p>

      <p className="boleta-pie">
        {gratis
          ? autoservicio
            ? "Lo cargás vos en dos minutos y te queda andando en el momento."
            : "Nos escribís por WhatsApp con el nombre del local y te lo dejamos andando el mismo día."
          : "En pesos, por Mercado Pago, con factura A o B."}
      </p>
    </div>
  );
}
