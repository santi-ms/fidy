/**
 * Portada.
 *
 * La idea de la que cuelga todo: la página no describe el producto, lo deja
 * tocar. Una sola tarjeta de sellos viva atraviesa el scroll — el visitante la
 * sella en el hero, le cambia el rubro en el medio y le escribe el nombre de su
 * local en el cierre, y los sellos que puso arriba siguen puestos abajo. Todo
 * lo demás que se ve es un recorte real del panel, del alta, del escáner o del
 * cartel, apoyado sobre papel con canto y sombra.
 *
 * Dos reglas que no se negocian:
 *
 * 1. Nada que no se pueda ver. Si una pantalla no existe en el producto, la
 *    sección va sin imagen antes que con una maqueta dibujada a mano.
 * 2. La cifra de negocios excluye los comercios de demostración. Contar los
 *    318 clientes sembrados de Café Rivadavia como clientes de la plataforma
 *    sería una mentira verificable a tres secciones de una sección que promete
 *    honestidad.
 */

import type { Metadata } from "next";
import Image from "next/image";
import {
  brand,
  waLink,
  waBase,
  formattedPrice,
  cafesPorMes,
} from "@/lib/brand";
import { cifrasPortada } from "@/lib/db-portada";
import { autoservicioActivo } from "@/lib/env";
import { planes } from "@/lib/plans";
import { Nav, Footer } from "@/components/chrome";
import { Tilde, FlechaAbajo } from "@/components/iconos";
import { Boleta } from "@/components/boleta";
import { BarraWhatsApp } from "@/components/barra-wa";
import { FlujoFidy } from "@/components/flujo-fidy";
import { MostradorHero, DespuesDeLaVisita, ComparacionPortada, ConfianzaFidy } from "@/components/landing-product";
import { CasosFidy } from "@/components/casos-fidy";
import { TutorialesFidy } from "@/components/tutoriales-fidy";
import s from "@/components/marketing.module.css";
import {
  PortadaProvider,
  TarjetaViva,
  PoneTuMarca,
} from "@/components/tarjeta-viva";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Fidy · La tarjeta de sellos, en el celular de tus clientes",
  description:
    "Tus clientes juntan sellos en la billetera del celular, sin instalar ninguna aplicación. Funciona en Android y iPhone. Hecho en Argentina, en pesos y con factura.",
};

const NUM = new Intl.NumberFormat("es-AR");

const WA_HERO = "Hola! Quiero probar Fidy gratis en mi local. Tengo un/a ";
const WA_BARRA = "Hola! Estoy en la página de Fidy y quiero preguntar algo.";

export default async function Home() {
  const cifras = cifrasPortada();
  const precio = formattedPrice();
  const cafes = cafesPorMes();
  const listaDePlanes = planes();

  const demoSlug = (process.env.NEXT_PUBLIC_DEMO_SLUG ?? "").trim();

  return (
    <PortadaProvider hoy={new Date().toISOString()}>
      <Nav />
      <main>

      {/* ── 2 · Hero: el mostrador ──────────────────────────────────────── */}
      <header className="hero" id="hero">
        <div className="container hero-grid">
          <div className="hero-copy">
            <p className="volanta">Para comercios donde la gente vuelve</p>

            <h1>
              Que tus clientes{" "}
              <span className="subrayado-tinta">
                vuelvan
                <svg viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true">
                  <path
                    d="M2 7 C 50 3, 120 10, 198 5"
                    stroke="currentColor"
                    strokeWidth="5"
                    fill="none"
                    strokeLinecap="round"
                    filter="url(#tinta-2)"
                  />
                </svg>
              </span>{" "}
              más seguido, sin la tarjeta de cartón.
            </h1>

            <p className="rubros-linea">
              Para cafeterías, heladerías, barberías, restaurantes, centros de
              spa y belleza, y lavaderos de autos.
            </p>

            <p className="lede">
              Tu cliente guarda la tarjeta en su celular. Tu equipo registra
              cada compra. Y vos ves quién vuelve, quién dejó de venir y a quién premiar.
            </p>

            <div className="accion">
              <a className="btn-ember" href={waLink(WA_HERO)}>
                Probalo gratis en tu local
              </a>
              <a className="link-texto" href="#precio">
                Ver cuánto sale
                <FlechaAbajo size={16} />
              </a>
            </div>

            <p className="microcopy">
              <Tilde size={16} />
              Gratis hasta 10 clientes, sin tarjeta de crédito y sin
              vencimiento. Si te sirve, seguís.
            </p>

            {cifras.comercios > 0 && (
              <div className="hero-confianza">
                <div className="confianza-logos">
                  <Image className="confianza-logo" src="/comercios/aroma-cafe.jpg" alt="Aroma Café" width={44} height={44} />
                  <Image className="confianza-logo confianza-logo-scooters" src="/comercios/scooters.jpg" alt="Scooters Sandwich Shop" width={44} height={44} />
                  <Image className="confianza-logo" src="/comercios/cafeteria.jpg" alt="Cafetería" width={44} height={44} />
                </div>
                <p>
                  <strong>+{NUM.format(cifras.comercios)} {cifras.comercios === 1 ? "negocio" : "negocios"}</strong>{" "}
                  ya {cifras.comercios === 1 ? "usa" : "usan"} fidy
                  <span className={s.businessNames}>Aroma Café · Scooters Sandwich Shop · y más comercios</span>
                </p>
              </div>
            )}
          </div>

          <div className={`collage ${s.heroStage}`}>
            <div className="collage-mancha" aria-hidden="true" />

            <div className="collage-tarjeta">
              <TarjetaViva inclinada />
            </div>

            <MostradorHero />

            <div className="collage-badges">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/badges/google-wallet-es-419.svg" alt="Añadir a Google Wallet" height={52} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/badges/apple-wallet-es.svg" alt="Agregar a Apple Wallet" height={52} />
            </div>
          </div>
        </div>

      </header>

      {/* La prueba ocupa el lugar de la antigua banda de estadísticas. */}
      {demoSlug && (
        <section className="prueba" id="probar" aria-labelledby="prueba-titulo">
          <div className="container prueba-inner">
            <div className="prueba-copy">
              <p className="volanta">Ponete del lado de tu cliente</p>
              <h2 id="prueba-titulo">Tu primera tarjeta Fidy, en tu celular.</h2>
              <p>Probá cómo se siente tenerla en tu billetera. Sin instalar una app.</p>
              <a className="prueba-link" href={`/alta/${demoSlug}`}>
                Probar la tarjeta <span aria-hidden="true">→</span>
              </a>
            </div>
            <div className="prueba-qr">
              <a href={`/alta/${demoSlug}`} aria-label="Abrir la tarjeta de prueba">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/qr/${demoSlug}?size=600`} alt="QR para probar la tarjeta Fidy en tu celular" width={132} height={132} />
              </a>
              <p><strong>Escaneá y probala</strong>Apuntá con la cámara de tu celular para empezar.</p>
            </div>
          </div>
        </section>
      )}

      {/* ── 5 · Lo dejamos andando nosotros ─────────────────────────────── */}
      <FlujoFidy />

      <CasosFidy waBase={waBase()} />
      <DespuesDeLaVisita />
      <TutorialesFidy />
      <ConfianzaFidy />

      {/* ── 9 · El precio ───────────────────────────────────────────────── */}
      <section className={s.homePrices} id="precio">
        <div className="container">
          <div className={s.heading}><span className={s.eyebrow}>Un plan para cada momento</span><h2>Probalo con tus primeros clientes. Crecé cuando te sirva.</h2></div>
          <p className={s.priceMore}><a className={s.textLink} href="/precios">Comparar los tres planes y sus condiciones →</a></p>
          <Boleta
            planes={listaDePlanes}
            waBase={waBase()}
            cafes={cafes}
            demoSlug={demoSlug}
            autoservicio={autoservicioActivo()}
          />
        </div>
      </section>

      {/* ── 11 · Preguntas ──────────────────────────────────────────────── */}
      <section className="faq" id="preguntas">
        <div className="container">
          <h2>Preguntas que siempre nos hacen</h2>
          {PREGUNTAS.map((p, i) => (
            <details key={p.q} open={i === 0}>
              <summary>
                {p.q}
                <span className="faq-mas" aria-hidden="true" />
              </summary>
              <div>{p.a}</div>
            </details>
          ))}
        </div>
      </section>

      <ComparacionPortada />

      {/* ── 12 · Cierre ─────────────────────────────────────────────────── */}
      <section className="cierre" id="contacto">
        <div className="container cierre-grid">
          <div>
            <h2>Escribí el nombre de tu local y mirá cómo te queda.</h2>
            <PoneTuMarca waBase={waBase()} />
            <p className="cierre-micro">
              Te contesta una persona, no un bot. Consultá los horarios en el centro de ayuda. En una semana
              la tenés andando en tu mostrador.
            </p>
            {brand.email && (
              <p className="cierre-mail">
                o escribinos a <a href={`mailto:${brand.email}`}>{brand.email}</a>
              </p>
            )}
          </div>

          <div className="cierre-tarjeta">
            <TarjetaViva ancho={340} />
          </div>
        </div>
      </section>

      </main>
      <Footer />

      <BarraWhatsApp precio={precio} href={waLink(WA_BARRA)} />
    </PortadaProvider>
  );
}

/* -------------------------------------------------------------------------- */
/*  Piezas                                                                     */
/* -------------------------------------------------------------------------- */

/* -------------------------------------------------------------------------- */
/*  Textos                                                                     */
/* -------------------------------------------------------------------------- */

const PREGUNTAS: Array<{ q: string; a: string }> = [
  {
    q: "¿Mi cliente tiene que bajar una aplicación?",
    a: "No necesita una app de Fidy. Puede guardar su tarjeta en Google Wallet en Android o Apple Wallet en iPhone. También puede usar la versión web si no tiene la billetera disponible.",
  },
  {
    q: "¿Y si mi cliente no tiene la billetera configurada?",
    a: "No necesita instalar una app de Fidy. Si no usa Google Wallet o Apple Wallet, puede abrir su tarjeta en la web y mostrar el código en la caja. Quien atiende también puede ingresarlo a mano.",
  },
  {
    q: "¿Y si el que atiende no lo carga?",
    a: "Es el problema de siempre, y por eso el sello se carga en dos toques desde el celular del empleado, sin instalar nada. En el panel ves quién cargó cada sello y a qué hora, así que si alguien no lo está usando te enterás enseguida. Y el cliente que ya tiene la tarjeta lo pide solo.",
  },
  {
    q: "¿Y si mi cliente es medio duro con el celular?",
    a: "Puede abrir el QR con la cámara del celular. Si necesita ayuda, el equipo del local puede acompañarlo en el alta. Después sólo tiene que mostrar su tarjeta o su código al comprar.",
  },
  {
    q: "¿El plan gratis tiene truco?",
    a: "No. Es el producto entero con un tope de 10 clientes con tarjeta: los seis programas, la tarjeta en Google Wallet y Apple Wallet, los avisos al celular y las campañas automáticas. No pedimos tarjeta de crédito y no vence. Lo que no incluye es el trabajo nuestro: el cartel lo imprimís vos, y el soporte con respuesta el mismo día es de los planes pagos. Cuando llegás a 10, los que ya tienen tarjeta siguen sumando sellos igual; lo único que se frena es el alta de clientes nuevos.",
  },
  {
    q: "¿Cuánto tengo que vender de más para que se pague?",
    a: "Depende de tu margen por venta, del premio que ofrezcas y del abono que elijas. No prometemos una cantidad de ventas: te damos las herramientas para registrar visitas y trabajar sobre la recompra.",
  },
  {
    q: "¿Me hacen factura?",
    a: "Sí. Factura A si sos responsable inscripto y descargás el IVA; factura B si sos monotributista. A nombre de tu CUIT, todos los meses, en pesos por Mercado Pago.",
  },
  {
    q: "¿Me van a aumentar el abono?",
    a: "Sí, esto es Argentina. Una vez por semestre, por IPC del INDEC, avisándote 60 días antes como manda la ley. Los aumentos de un día para el otro los sufrimos todos.",
  },
  {
    q: "¿Cuánto tarda en estar andando?",
    a: "Una semana. Cargamos tu programa, diseñamos la tarjeta con tu marca y te mandamos el cartel para el mostrador.",
  },
  {
    q: "¿Y si quiero dejarlo?",
    a: "Avisás y listo. No hay permanencia ni multa, y los datos de tus clientes te los mandamos en una planilla el mismo día.",
  },
  {
    q: "¿Para qué negocio NO sirve?",
    a: "Si tu cliente te compra una vez en la vida, no sirve. Una inmobiliaria, un service de aire, una casa de electrodomésticos: ahí no hay nada que fidelizar. Esto sirve donde la gente vuelve por lo menos una vez por mes.",
  },
];
