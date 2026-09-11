"use client";

import { TarjetaViva, TiraDeRubros, usePortada } from "./tarjeta-viva";
import type { RubroId } from "./tarjeta-viva";
import s from "./marketing.module.css";

const CASOS: Record<RubroId, { titulo: string; programa: string; mostrador: string; accion: string; objetivo: string }> = {
  cafeteria: { titulo: "Que el café de siempre tenga un motivo más.", programa: "Sellos: juntá 10 y llevate un café de regalo.", mostrador: "El empleado registra cada compra desde su celular. Tu cliente ve cuánto le falta.", accion: "Activá el aviso de cercanía al premio para quien está a un sello.", objetivo: "Dar un motivo concreto para elegirte en la próxima pausa." },
  heladeria: { titulo: "Que la próxima salida también sea a tu heladería.", programa: "Sellos: al completar la tarjeta, un cuarto kilo de regalo.", mostrador: "Tu equipo suma un sello por la compra que cumple las condiciones de tu programa.", accion: "Revisá quién hace tiempo no viene y contactalo desde el panel.", objetivo: "Convertir una compra ocasional en una costumbre." },
  barberia: { titulo: "Que el próximo corte ya tenga lugar.", programa: "Abono: cuatro cortes incluidos por mes, como ejemplo.", mostrador: "Cada visita descuenta un uso del cupo. El cliente puede consultar cuántos le quedan.", accion: "Revisá los consumos del abono y los clientes que dejaron de venir.", objetivo: "Ordenar los consumos y fomentar la continuidad. El cobro del abono lo gestiona tu negocio." },
  peluqueria: { titulo: "Que cada servicio sume para el próximo.", programa: "Puntos: acumulá según el monto gastado y canjealos por un tratamiento, por ejemplo.", mostrador: "Tu equipo registra el importe de la compra. La tarjeta muestra los puntos acumulados.", accion: "Consultá los puntos y las visitas de cada cliente desde el panel.", objetivo: "Premiar a tus clientes aunque cada servicio tenga un precio distinto." },
  petshop: { titulo: "Que cuidar a su mascota también les devuelva algo.", programa: "Cashback: devolvé el 5% de cada compra como saldo para otra visita, por ejemplo.", mostrador: "Registrás el monto de la compra y el cliente acumula saldo en su tarjeta.", accion: "El cliente puede usar su saldo en una próxima compra. Vos consultás sus movimientos desde el panel.", objetivo: "Dar un motivo para volver a comprar en tu local." },
  gimnasio: { titulo: "Que la constancia tenga su reconocimiento.", programa: "Descuentos por nivel: definí niveles y sus porcentajes. Por ejemplo, Oro con un 10% de descuento.", mostrador: "Registrás las compras y la tarjeta refleja el nivel y el beneficio que le corresponde al cliente.", accion: "Consultá el historial de cada cliente y ajustá las condiciones de tus niveles.", objetivo: "Reconocer la fidelidad con beneficios que crecen con el cliente." },
  giftcard: { titulo: "Que regalar sea dar la libertad de elegir.", programa: "Gift card: una tarjeta con saldo para gastar en tu negocio. Por ejemplo, $15.000 de regalo.", mostrador: "Cada compra descuenta del saldo disponible. El cliente lo consulta desde su billetera.", accion: "Revisá los consumos y el saldo restante desde el panel.", objetivo: "Ofrecer un regalo que se puede disfrutar en una o varias compras. El cobro lo gestiona tu negocio." },
};

export function CasosFidy({ waBase }: { waBase: string }) {
  const { rubro } = usePortada();
  const caso = CASOS[rubro.id];
  return <section className={`${s.section} ${s.cases}`} id="para-tu-negocio" aria-labelledby="casos-titulo">
    <div className="container">
      <div className={s.heading}><span className={s.eyebrow}>No todos los negocios premian igual</span><h2 id="casos-titulo">Así podría funcionar en el tuyo.</h2><p>Elegí un rubro y recorré un ejemplo. El premio y las condiciones los definís vos.</p></div>
    </div>
    <TiraDeRubros />
    <div className="container">
      <div className={s.caseBody}>
        <div className={s.caseVisual}><TarjetaViva ancho={340} /><p>Tarjeta interactiva de ejemplo · no es un caso de resultados</p></div>
        <div className={s.caseText} aria-live="polite" aria-atomic="true">
          <span className={s.eyebrow}>{rubro.programa} / {rubro.nombre}</span><h3>{caso.titulo}</h3>
          <dl><dt>El programa</dt><dd>{caso.programa}</dd><dt>En el mostrador</dt><dd>{caso.mostrador}</dd><dt>Después de la visita</dt><dd>{caso.accion}</dd><dt>Qué buscás lograr</dt><dd>{caso.objetivo}</dd></dl>
          <a className={s.textLink} href={`${waBase}${encodeURIComponent(`Hola! Quiero armar un programa de ${rubro.programa.toLowerCase()} para mi negocio.`)}`}>Armar uno para mi negocio →</a>
        </div>
      </div>
      <div className={s.morePrograms}>
        <div><h3>Puntos</h3><p>Premiá por el monto gastado. Útil si cada compra tiene un valor distinto.</p></div>
        <div><h3>Descuento y cashback</h3><p>Ofrecé un porcentaje por nivel o devolvé saldo para otra visita.</p></div>
        <div><h3>Gift cards</h3><p>Una tarjeta con saldo que tus clientes pueden regalar.</p></div>
      </div>
    </div>
  </section>;
}
