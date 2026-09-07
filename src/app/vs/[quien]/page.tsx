/**
 * Páginas comparativas.
 *
 * Existen por dos motivos. Uno es de búsqueda: quien está por contratar algo
 * busca "X contra Y" antes de decidir, y si no estás en esa página la discusión
 * la gana el otro por default. El otro es que Gastuki ya tiene cinco páginas
 * así, una de ellas apuntada exactamente a este producto.
 *
 * REGLA QUE NO SE NEGOCIA: acá no se miente sobre un competidor. Todo dato de
 * un tercero está verificado contra su propio sitio y fechado; si no se pudo
 * verificar, no se escribe. Y cada página tiene una sección diciendo cuándo el
 * otro es mejor opción — no por buena gente, sino porque una comparación donde
 * el autor gana todos los renglones no se la cree nadie, y ahí perdés al lector
 * que estaba por comprar.
 */

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { brand, waLink, formattedPrice } from "@/lib/brand";
import { TOPE_FREE } from "@/lib/plans";
import { Nav, Footer } from "@/components/chrome";
import { Filete } from "@/components/tinta";

export const revalidate = 86400;

interface Fila {
  que: string;
  otro: string;
  fidy: string;
}

interface Comparativa {
  slug: string;
  titulo: string;
  h1: string;
  lede: string;
  otroNombre: string;
  filas: Fila[];
  cuandoElOtro: { titulo: string; texto: string };
  verificado?: string;
  cierre: string;
  wa: string;
}

function comparativas(): Comparativa[] {
  const precio = formattedPrice();

  return [
    {
      slug: "tarjeta-de-carton",
      titulo: `Fidy o la tarjeta de cartón · ${brand.name}`,
      h1: "La tarjeta de cartón contra la del celular",
      lede:
        "La de cartón funciona y es gratis. El problema no es que no funcione: " +
        "es que no te deja enterarte de nada.",
      otroNombre: "Cartón",
      filas: [
        { que: "Qué sale", otro: "La impresión, cada vez", fidy: `${precio} por mes, por local` },
        { que: "Si el cliente la pierde", otro: "Pierde todos los sellos y no vuelve a empezar", fidy: "Está en la billetera del celular, no se pierde" },
        { que: "Saber quién es tu cliente", otro: "No sabés ni el nombre", fidy: "Nombre, teléfono, visitas y cuánto gastó" },
        { que: "Saber quién dejó de venir", otro: "Te enterás cuando ya se fue hace meses", fidy: "El panel te los marca a los 21 días" },
        { que: "Escribirle a un cliente", otro: "Imposible", fidy: "WhatsApp con el mensaje escrito, o aviso al celular" },
        { que: "Que no te sellen de más", otro: "Cualquiera con un sello igual la llena", fidy: "Cada sello con hora y nombre de quien lo cargó" },
        { que: "Saber si sirve", otro: "Intuición", fidy: "Cuántos volvieron y cuántos premios entregaste" },
        { que: "Cambiar el premio", otro: "Reimprimir todo", fidy: "Se cambia en el día y las tarjetas ya emitidas se actualizan solas" },
        { que: "Lo que tiene que hacer el cliente", otro: "Acordarse de traerla", fidy: "Nada: ya la tiene en el teléfono" },
      ],
      cuandoElOtro: {
        titulo: "Cuándo el cartón te alcanza",
        texto:
          "Si tenés veinte clientes y los conocés a todos por el nombre, el cartón " +
          "te alcanza y no necesitás pagar nada. Esto empieza a rendir cuando son " +
          "suficientes como para que no te acuerdes de quién dejó de venir — y ahí " +
          "es justo cuando el cartón deja de servir, porque el problema pasa a ser " +
          "la información, no el premio.",
      },
      cierre:
        "Probalo gratis con hasta " + TOPE_FREE + " clientes y comparalo contra tu cartón. " +
        "Si no te sirve, seguís con el cartón y no perdiste nada.",
      wa: "Hola! Hoy uso tarjeta de cartón y quiero probar Fidy en mi local.",
    },
    {
      slug: "loopy-loyalty",
      titulo: `Fidy o Loopy Loyalty · ${brand.name}`,
      h1: "Loopy Loyalty contra Fidy, para un comercio argentino",
      lede:
        "Loopy Loyalty es el líder mundial de este producto y hace años que " +
        "funciona bien. La diferencia no está en la tecnología: está en que uno " +
        "cobra en dólares y el otro te hace factura argentina.",
      otroNombre: "Loopy",
      filas: [
        { que: "Precio de entrada", otro: "US$ 25 por mes (plan Starter)", fidy: `${precio} por mes, por local` },
        { que: "Anual", otro: "US$ 250 por año", fidy: "Dos meses de regalo pagando el año" },
        { que: "En qué moneda", otro: "Dólares, con tarjeta internacional", fidy: "Pesos, por Mercado Pago" },
        { que: "Factura", otro: "Del exterior", fidy: "Factura A o B a tu CUIT" },
        { que: "Impuestos de tu tarjeta", otro: "Los que correspondan al pago al exterior", fidy: "Ninguno: es una compra local" },
        { que: "Plan gratis", otro: "No tiene. 15 días de prueba, sin tarjeta", fidy: `Gratis hasta ${TOPE_FREE} clientes, sin vencimiento` },
        { que: "Clientes", otro: "Sin límite en todos los planes", fidy: "Sin límite en los planes pagos" },
        { que: "Locales en el plan de entrada", otro: "1", fidy: "1 (el abono es por local)" },
        { que: "Soporte", otro: "En inglés", fidy: "Por WhatsApp, en castellano y en tu horario" },
        { que: "El alta", otro: "La hacés vos", fidy: "La hacemos nosotros, en una semana" },
      ],
      cuandoElOtro: {
        titulo: "Cuándo te conviene Loopy",
        texto:
          "Si tenés locales en varios países, si necesitás diez diseños de tarjeta " +
          "distintos, o si te importa contratarle a una empresa con años de " +
          "trayectoria y miles de comercios andando, andá con Loopy. Nosotros " +
          "arrancamos hace poco y no te vamos a decir lo contrario. Fidy tiene " +
          "sentido si tenés uno o dos locales en Argentina y querés pagar en pesos, " +
          "con factura, y que te atienda alguien que entiende de qué hablás.",
      },
      verificado:
        "Los precios y condiciones de Loopy Loyalty salen de loopyloyalty.com/pricing, " +
        "consultado el 6 de septiembre de 2026. Si cambiaron, escribinos y lo corregimos.",
      cierre:
        `Probá Fidy gratis con hasta ${TOPE_FREE} clientes. Si después preferís Loopy, ` +
        "te llevás los datos de tus clientes en una planilla el mismo día.",
      wa: "Hola! Estuve mirando Loopy Loyalty y quiero saber más de Fidy.",
    },
  ];
}

function buscar(slug: string): Comparativa | undefined {
  return comparativas().find((c) => c.slug === slug);
}

export function generateStaticParams() {
  return comparativas().map((c) => ({ quien: c.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ quien: string }>;
}): Promise<Metadata> {
  const { quien } = await params;
  const c = buscar(quien);
  if (!c) return {};
  return { title: c.titulo, description: c.lede };
}

export default async function VsPage({
  params,
}: {
  params: Promise<{ quien: string }>;
}) {
  const { quien } = await params;
  const c = buscar(quien);
  if (!c) notFound();

  return (
    <>
      <Nav />

      <main className="vs">
        <div className="container">
          <h1>{c.h1}</h1>
          <p className="lede">{c.lede}</p>

          <div className="vs-tabla-envoltorio">
            <table className="vs-tabla">
              <thead>
                <tr>
                  <th />
                  <th>{c.otroNombre}</th>
                  <th className="vs-nuestra">{brand.name}</th>
                </tr>
              </thead>
              <tbody>
                {c.filas.map((f) => (
                  <tr key={f.que}>
                    <th scope="row">{f.que}</th>
                    <td>{f.otro}</td>
                    <td className="vs-nuestra">{f.fidy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {c.verificado && <p className="vs-fuente">{c.verificado}</p>}

          <Filete seed={3} />

          {/* Sin esta sección la comparación no se la cree nadie. */}
          <section className="vs-honesto">
            <h2>{c.cuandoElOtro.titulo}</h2>
            <p>{c.cuandoElOtro.texto}</p>
          </section>

          <section className="vs-cierre">
            <p>{c.cierre}</p>
            <a className="btn-ember" href={waLink(c.wa)}>
              Escribinos por WhatsApp
            </a>
            <p className="vs-volver">
              <a href="/">Ver cómo funciona Fidy</a>
            </p>
          </section>
        </div>
      </main>

      <Footer />
    </>
  );
}
