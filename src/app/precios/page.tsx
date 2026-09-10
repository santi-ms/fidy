import type { Metadata } from "next";
import Link from "next/link";
import { Nav, Footer } from "@/components/chrome";
import { ConfianzaFidy } from "@/components/landing-product";
import { planes, TOPE_FREE } from "@/lib/plans";
import { pesos, waLink } from "@/lib/brand";
import { autoservicioActivo } from "@/lib/env";
import s from "@/components/marketing.module.css";

export const metadata: Metadata = { title: "Precios y planes · Fidy", description: "Compará el plan gratis, mensual y anual de Fidy. Precios en pesos argentinos, por local y con IVA incluido." };

export default function Precios() {
  const lista = planes();
  return <><Nav /><main className={s.page}><div className="container">
    <header className={s.pageHeading}><span className={s.eyebrow}>Simple, también para pagar</span><h1>Empezá gratis. Elegí cómo seguir.</h1><p>El mismo producto, con el acompañamiento y el espacio que necesita tu local. Precios en pesos argentinos, IVA incluido.</p></header>
    <div className={s.priceGrid}>{lista.map(p => <article className={`${s.priceCard} ${p.id === "mensual" ? s.featured : ""}`} key={p.id}>
      <h2>{p.nombre}</h2><p className={s.priceNumber}>{p.porMes === 0 ? "Gratis" : pesos(p.porMes)}</p>
      <p className={s.priceUnit}>{p.porMes === 0 ? `Hasta ${p.tope} clientes con tarjeta` : "por mes / por local · IVA incluido"}</p>
      <p>{p.gancho}</p>{p.deUnaVez ? <p><strong>Pago anual: {pesos(p.deUnaVez)}.</strong> El importe por mes es una equivalencia, no una cuota mensual.</p> : null}
      <ul>{p.incluye.map(item => <li key={item}>{item}</li>)}</ul>
      {p.noIncluye.length > 0 && <p><strong>No incluye:</strong> cartel impreso y enviado, ni soporte con respuesta garantizada el mismo día.</p>}
      <a className="btn-ember" href={p.id === "free" && autoservicioActivo() ? "/registro" : waLink(`Hola! Quiero el plan ${p.id === "free" ? "gratis" : p.nombre.toLowerCase()} de Fidy para mi local.`)}>{p.cta}</a>
    </article>)}</div>
    <p className={s.priceNote}>El plan gratis no vence ni pide tarjeta de crédito. Al llegar a {TOPE_FREE} clientes, sus tarjetas siguen funcionando; para dar de alta más clientes necesitás un plan pago.</p>
    <section className={s.section} aria-labelledby="condiciones-titulo"><div className={s.heading}><span className={s.eyebrow}>Antes de elegir</span><h2 id="condiciones-titulo">Lo importante, a la vista.</h2></div>
      <div className={s.morePrograms}>
        <div><h3>¿Cómo empiezo?</h3><p>{autoservicioActivo() ? "Podés crear tu local con el plan gratis o pedirnos ayuda por WhatsApp." : "Escribinos por WhatsApp. Por ahora el alta la coordinamos con vos, también para el plan gratis."}</p></div>
        <div><h3>¿Cómo se cobra?</h3><p>Por Mercado Pago, con factura. El mensual se paga mes a mes; el anual se abona completo al comenzar el período.</p></div>
        <div><h3>¿Y si no quiero seguir?</h3><p>Podés pedir la baja y exportar tus datos. Revisá las <Link href="/terminos">condiciones del servicio</Link> antes de contratar, especialmente si elegís el pago anual.</p></div>
      </div>
      <p className={s.priceNote}>¿Todavía no viste cómo funciona? <Link href="/#como-funciona">Recorré el paso a paso</Link> o <Link href="/soporte">hablá con nosotros</Link>.</p>
    </section>
  </div><ConfianzaFidy /></main><Footer /></>;
}
