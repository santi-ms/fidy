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
 * 2. Los números de la banda excluyen los comercios de demostración. Contar los
 *    318 clientes sembrados de Café Rivadavia como clientes de la plataforma
 *    sería una mentira verificable a tres secciones de una sección que promete
 *    honestidad.
 */

import type { Metadata } from "next";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  brand,
  waLink,
  waBase,
  formattedPrice,
  priceMonthly,
  cafesPorMes,
} from "@/lib/brand";
import { cifrasPortada } from "@/lib/db-portada";
import { autoservicioActivo } from "@/lib/env";
import { planes } from "@/lib/plans";
import { Nav, Footer } from "@/components/chrome";
import { Filete } from "@/components/tinta";
import { Tilde, FlechaAbajo, WhatsApp } from "@/components/iconos";
import { Calculadora } from "@/components/calculadora";
import { Boleta } from "@/components/boleta";
import { BarraWhatsApp } from "@/components/barra-wa";
import {
  PortadaProvider,
  TarjetaViva,
  TiraDeRubros,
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

/** Las fotos propias no están versionadas: si no están, la sección se adapta. */
function hayFoto(nombre: string): boolean {
  return existsSync(join(process.cwd(), "public", "fotos", nombre));
}

export default async function Home() {
  const cifras = cifrasPortada();
  const mensual = priceMonthly();
  const precio = formattedPrice();
  const cafes = cafesPorMes();
  const listaDePlanes = planes();

  const demoSlug = (process.env.NEXT_PUBLIC_DEMO_SLUG ?? "").trim();
  const fotoCartel = hayFoto("cartel-mostrador.jpg");
  const fotoSanti = hayFoto("santi.jpg");

  const arranque = new Intl.DateTimeFormat("es-AR", {
    month: "long",
    year: "numeric",
  }).format(new Date(2026, 8, 1));

  return (
    <PortadaProvider hoy={new Date().toISOString()}>
      <Nav />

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
              Para cafeterías, barberías, peluquerías, heladerías, petshops y
              gimnasios.
            </p>

            <p className="lede">
              Tu cliente escanea un QR en el mostrador y la tarjeta le queda al
              lado de la del banco. Vos ves quién vuelve y quién se está yendo.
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
          </div>

          {/* La tarjeta sola.
              Antes esto era un collage de cinco piezas: la tarjeta, el sello
              para apretar, y dos fichas con números del panel. Quedó la
              tarjeta y los dos badges de billetera, que son lo único que hay
              que entender acá: qué le queda al cliente y dónde. */}
          <div className="collage">
            <div className="collage-mancha" aria-hidden="true" />

            <div className="collage-tarjeta">
              <TarjetaViva inclinada />
            </div>

            <div className="collage-badges">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/badges/google-wallet-es-419.svg" alt="Añadir a Google Wallet" height={52} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/badges/apple-wallet-es.svg" alt="Agregar a Apple Wallet" height={52} />
            </div>
          </div>
        </div>

        {demoSlug && (
          <div className="container prueba">
            <div className="prueba-qr">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/qr/${demoSlug}?size=600`} alt="" width={132} height={132} />
              <p>
                Escaneá esto con la cámara. En veinte segundos tenés una tarjeta
                de prueba en tu propia billetera, sin registrarte.
              </p>
            </div>
            {/* En el celular una cámara no puede apuntarse a sí misma, y ese es
                el 80% del tráfico de este rubro. Un toque en vez de un QR. */}
            <a className="prueba-link" href={`/alta/${demoSlug}`}>
              Probala en tu propio celular →
            </a>
          </div>
        )}
      </header>

      {/* ── 3 · Banda de tres números ───────────────────────────────────── */}
      <section className="banda">
        <div className="container banda-grid">
          {cifras.arranque ? (
            <p className="banda-arranque">
              Arrancamos en {arranque}. {cifras.comercios === 1 ? "Va" : "Van"}{" "}
              <b>{NUM.format(cifras.comercios)}</b>{" "}
              {plural(cifras.comercios, "comercio")},{" "}
              <b>{NUM.format(cifras.tarjetas)}</b>{" "}
              {plural(cifras.tarjetas, "tarjeta")} y{" "}
              <b>{NUM.format(cifras.sellos30)}</b>{" "}
              {plural(cifras.sellos30, "sello")}{" "}
              {cifras.sellos30 === 1 ? "cargado" : "cargados"}.
            </p>
          ) : (
            <>
              <Cifra n={cifras.comercios} etiqueta="comercios andando" />
              <Filete vertical seed={2} />
              <Cifra n={cifras.tarjetas} etiqueta="tarjetas en billeteras" />
              <Filete vertical seed={3} />
              <Cifra n={cifras.sellos30} etiqueta="sellos cargados en 30 días" />
            </>
          )}
        </div>
      </section>

      {/* ── 5 · Lo dejamos andando nosotros ─────────────────────────────── */}
      <section className="pasos" id="como-funciona">
        <div className="container">
          <h2>Lo dejamos andando nosotros. Vos atendés igual que siempre.</h2>

          <ol className="pasos-lista">
            <Paso
              n="01"
              titulo="Lo armamos nosotros"
              ancho={240}
              img={fotoCartel ? "/fotos/cartel-mostrador.jpg" : "/capturas/cartel.png"}
              alt={
                fotoCartel
                  ? "El cartel de Fidy apoyado en el mostrador de una cafetería"
                  : "Cartel para el mostrador con el QR del programa de fidelidad"
              }
              irregular={fotoCartel}
            >
              Nos pasás el logo y nos decís qué querés premiar. En una semana
              tenés la tarjeta con tu marca y el cartel del mostrador impreso,
              listo para apoyar al lado de la caja.
            </Paso>

            <Paso
              n="02"
              titulo="Tu cliente escanea el QR del mostrador"
              ancho={300}
              img="/capturas/alta.png"
              alt="Pantalla de alta en el celular: nombre, celular y consentimiento"
              pie={
                <>
                  Ocho de cada diez argentinos ya pagan con QR en el mostrador.
                  No hay nada nuevo que explicarle.{" "}
                  <cite>iProUP, septiembre de 2026</cite>
                </>
              }
            >
              Con la cámara, el mismo gesto de cuando te paga. Deja el nombre y
              el celular, y en veinte segundos tiene la tarjeta.
            </Paso>

            <Paso
              n="03"
              titulo="Le queda en la billetera"
              ancho={260}
              img="/capturas/tarjeta.png"
              alt="La tarjeta de sellos en el celular, con los botones para agregarla a Google Wallet y a Apple Wallet"
            >
              En Google Wallet o en Apple Wallet, al lado de las tarjetas del
              banco. No hay ninguna aplicación que instalar.
            </Paso>

            <Paso
              n="04"
              titulo="Vos le sumás el sello"
              ancho={280}
              img="/capturas/escaneo.png"
              alt="Pantalla del escáner con el código de la tarjeta y el monto de la compra"
            >
              El que está atendiendo escanea el código del cliente desde su
              propio celular. Le llega el aviso al instante. No hace falta
              comprar ningún aparato.
            </Paso>
          </ol>
        </div>
      </section>

      {/* ── 6 · Elegí cómo querés premiar ───────────────────────────────── */}
      <section className="programas">
        <div className="container programas-cabeza">
          <h2>Elegí cómo querés premiar.</h2>
          <p>
            Una cafetería premia la visita número diez. Un gimnasio cobra un
            abono. Una peluquería vende gift cards antes de las fiestas. Elegís
            el que te sirve y lo cambiás cuando quieras.
          </p>
        </div>

        <TiraDeRubros />

        <div className="container programas-split">
          <div className="programas-tarjeta">
            <TarjetaViva ancho={340} />
          </div>

          <ul className="programas-lista">
            {LEYENDAS.map((l, i) => (
              <li key={l.nombre}>
                {i > 0 && <Filete seed={((i % 5) + 1) as 1 | 2 | 3 | 4 | 5} />}
                <h3>
                  {l.nombre}
                  <span>{l.rubros}</span>
                </h3>
                <p>{l.texto}</p>
              </li>
            ))}
          </ul>
        </div>

        <p className="container programas-cierre">
          El programa te lo configuramos nosotros. Si querés cambiarlo, lo pedís
          por WhatsApp y te lo cambiamos el mismo día.
        </p>
      </section>

      {/* ── 7 · Lo que el cartón nunca te va a dar ──────────────────────── */}
      <section className="tinta-banda">
        <div className="container tinta-grid">
          <div className="tinta-grande">
            <h2>Lo que el cartón nunca te va a dar</h2>
            <h3>Nadie te hace trampa</h3>
            <p>
              Cada sello queda registrado con el nombre de quien lo cargó y la
              hora. La misma tarjeta no puede sumar dos veces por una compra, y
              el que atiende tiene que decir quién es antes de sellar.
            </p>
          </div>

          <div className="tinta-chicos">
            {CHICOS.map((c, i) => (
              <div key={c.titulo}>
                {i > 0 && <Filete seed={((i % 5) + 1) as 1 | 2 | 3 | 4 | 5} />}
                <h3>{c.titulo}</h3>
                <p>{c.texto}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── 9 · El precio ───────────────────────────────────────────────── */}
      <section className="precio-seccion" id="precio">
        <div className="container">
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

      {/* ── 12 · Cierre ─────────────────────────────────────────────────── */}
      <section className="cierre" id="contacto">
        <div className="container cierre-grid">
          <div>
            <h2>Escribí el nombre de tu local y mirá cómo te queda.</h2>
            <PoneTuMarca waBase={waBase()} />
            <p className="cierre-micro">
              Te contesta una persona, no un bot. Lunes a sábado. En una semana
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

      <Footer />

      <BarraWhatsApp precio={precio} href={waLink(WA_BARRA)} />
    </PortadaProvider>
  );
}

/* -------------------------------------------------------------------------- */
/*  Piezas                                                                     */
/* -------------------------------------------------------------------------- */

/** "1 comercios" es la clase de detalle que delata que atrás no hay nadie. */
function plural(n: number, singular: string): string {
  return n === 1 ? singular : `${singular}s`;
}

function Cifra({ n, etiqueta }: { n: number; etiqueta: string }) {
  return (
    <div className="cifra">
      <span className="cifra-n">{NUM.format(n)}</span>
      <span className="cifra-e">{etiqueta}</span>
    </div>
  );
}

function Paso({
  n,
  titulo,
  children,
  img,
  alt,
  ancho,
  pie,
  irregular,
}: {
  n: string;
  titulo: string;
  children: React.ReactNode;
  img: string;
  alt: string;
  ancho: number;
  pie?: React.ReactNode;
  irregular?: boolean;
}) {
  return (
    <li>
      <div className="paso-texto">
        <h3>
          <span className="paso-num" aria-hidden="true">
            {n} —
          </span>
          <span className="paso-titulo">{titulo}</span>
        </h3>
        <p>{children}</p>
        {pie && <p className="paso-pie">{pie}</p>}
      </div>
      <div className="paso-img" style={{ ["--paso-w" as string]: `${ancho}px` }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={img} alt={alt} className={irregular ? "foto" : "captura"} />
      </div>
    </li>
  );
}

/* -------------------------------------------------------------------------- */
/*  Textos                                                                     */
/* -------------------------------------------------------------------------- */

const LEYENDAS = [
  {
    nombre: "Sellos",
    rubros: "cafeterías, heladerías, panaderías",
    texto:
      "Cada 10 cafés, el próximo va de regalo. El más fácil de explicar y el que más se usa.",
  },
  {
    nombre: "Puntos",
    rubros: "ferreterías, dietéticas, petshops",
    texto:
      "Suma por cada peso gastado, con premios por nivel. Sirve cuando el ticket es muy variable.",
  },
  {
    nombre: "Descuento por nivel",
    rubros: "peluquerías, lavaderos",
    texto: "Un porcentaje que sube a medida que vuelve.",
  },
  {
    nombre: "Cashback",
    rubros: "kioscos, dietéticas",
    texto: "Plata que le devolvés como saldo para la próxima visita.",
  },
  {
    nombre: "Abono mensual",
    rubros: "gimnasios, estudios, barberías",
    texto: "Una cuota con consumos incluidos.",
  },
  {
    nombre: "Gift card",
    rubros: "todos, sobre todo antes de las fiestas",
    texto: "Saldo que tus clientes compran para regalarle a otro.",
  },
];

const CHICOS = [
  {
    titulo: "Le avisás sin gastar en SMS",
    texto:
      "Le llega una notificación al celular cuando suma un sello o cuando está a un paso del premio. No pagás por mensaje.",
  },
  {
    titulo: "Las campañas se mandan solas, pero las prendés vos",
    texto:
      "Cumpleaños, clientes dormidos y gente a un sello del premio. Vos elegís cuáles salen y ves qué se mandó.",
  },
  {
    titulo: "Los datos son tuyos",
    texto:
      "Nombre, teléfono, visitas y consumo. Te los llevás en una planilla el día que se te ocurra.",
  },
];

const INCLUIDO = [
  "El alta la hacemos nosotros",
  "Todos tus clientes y todas tus tarjetas, sin límite",
  "Los seis tipos de programa, y los cambiás cuando quieras",
  "Avisos al celular de tus clientes, sin pagar por mensaje",
  "Las campañas automáticas",
  "El cartel del mostrador, diseñado e impreso",
  "Soporte por WhatsApp, te contesta una persona",
];

const PREGUNTAS: Array<{ q: string; a: string }> = [
  {
    q: "¿Mi cliente tiene que bajar una aplicación?",
    a: "No, y es la diferencia más importante con casi todo lo que hay dando vueltas. La tarjeta se guarda en la billetera que ya trae el celular: Google Wallet en Android, Apple Wallet en iPhone. Se agrega con un toque.",
  },
  {
    q: "¿Y si mi cliente no tiene la billetera configurada?",
    a: "En Android, Google Wallet viene de fábrica y no hay nada que configurar. En iPhone, Apple Wallet también. Y el alta es un link común, no una app: si igual a alguien no le abre, la tarjeta le queda como página web, con un código de diez caracteres que muestra en la caja y que vos le cargás a mano en diez segundos. No queda nadie afuera.",
  },
  {
    q: "¿Y si el que atiende no lo carga?",
    a: "Es el problema de siempre, y por eso el sello se carga en dos toques desde el celular del empleado, sin instalar nada. En el panel ves quién cargó cada sello y a qué hora, así que si alguien no lo está usando te enterás enseguida. Y el cliente que ya tiene la tarjeta lo pide solo.",
  },
  {
    q: "¿Y si mi cliente es medio duro con el celular?",
    a: "Si ya te paga con QR, sabe usarlo: ocho de cada diez argentinos pagan así en el mostrador. Es exactamente el mismo gesto.",
  },
  {
    q: "¿El plan gratis tiene truco?",
    a: "No. Es el producto entero con un tope de 10 clientes con tarjeta: los seis programas, la tarjeta en Google Wallet y Apple Wallet, los avisos al celular y las campañas automáticas. No pedimos tarjeta de crédito y no vence. Lo que no incluye es el trabajo nuestro: el cartel lo imprimís vos, y el soporte con respuesta el mismo día es de los planes pagos. Cuando llegás a 10, los que ya tienen tarjeta siguen sumando sellos igual; lo único que se frena es el alta de clientes nuevos.",
  },
  {
    q: "¿Cuánto tengo que vender de más para que se pague?",
    a: "Al precio de hoy, seis cafés al mes. Un solo cliente que vuelva una vez más por semana ya lo cubre.",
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
