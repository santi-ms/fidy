import type { Metadata } from "next";
import Link from "next/link";
import { Nav, Footer } from "@/components/chrome";
import { waLink } from "@/lib/brand";
import s from "@/components/marketing.module.css";

export const metadata: Metadata = { title: "Compará tus opciones de fidelización · Fidy", description: "Qué mirar al elegir un programa de fidelidad: uso en el mostrador, billeteras digitales, datos de clientes, precio y acompañamiento." };

export default function Comparar() {
  return <><Nav /><main className={s.page}><div className="container">
    <header className={s.pageHeading}><span className={s.eyebrow}>Elegí con información</span><h1>¿Qué forma de fidelizar le sirve a tu negocio?</h1><p>La mejor opción es la que tu equipo puede usar todos los días y tus clientes entienden sin una explicación larga.</p></header>
    <div className={s.comparisonGrid}>
      <Link className={s.comparisonCard} href="/vs/tarjeta-de-carton"><span className={s.eyebrow}>Papel o digital</span><h2>Fidy vs. tarjeta de cartón</h2><p>Compará qué cambia al pasar del sello en papel a una tarjeta en el celular: registros, contacto con clientes y uso en la caja.</p><span className={s.textLink}>Ver la comparación →</span></Link>
      <Link className={s.comparisonCard} href="/vs/loopy-loyalty"><span className={s.eyebrow}>Dos opciones digitales</span><h2>Fidy vs. Loopy Loyalty</h2><p>Revisá las diferencias de implementación, cobro y soporte. La comparativa indica la fecha de referencia de sus precios.</p><span className={s.textLink}>Ver la comparación →</span></Link>
    </div>
    <section className={s.section}><div className={s.heading}><h2>Antes de elegir, hacé estas tres preguntas.</h2></div><div className={s.morePrograms}>
      <div><h3>¿Quién registra cada compra?</h3><p>En Fidy la confirma quien atiende, desde el celular. Abrir el QR o acercarse a una etiqueta NFC no acredita una compra por sí solo.</p></div>
      <div><h3>¿Puedo llevarme mis datos?</h3><p>En Fidy tenés un panel de clientes con exportación. No dependés de contar tarjetas guardadas en un cajón.</p></div>
      <div><h3>¿Cuál es el costo completo?</h3><p>Compará moneda, impuestos, límites y ayuda incluida. <Link href="/precios">Los planes de Fidy están acá</Link>.</p></div>
    </div></section>
    <a className="btn-ember" href={waLink("Hola! Estoy comparando opciones de fidelización y quiero consultarles por mi negocio.")}>Ayudame a elegir para mi local</a>
  </div></main><Footer /></>;
}
