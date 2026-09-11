"use client";

/**
 * La tarjeta viva.
 *
 * Es UN solo objeto con UN solo estado que atraviesa toda la portada: el
 * visitante la sella en el hero, le cambia el rubro en la sección de
 * programas, y le escribe el nombre de su local en el cierre — y los sellos
 * que puso arriba siguen puestos abajo. Esa continuidad es el argumento
 * entero, y es lo que ninguna plantilla puede tener, porque para sostenerla
 * hace falta que atrás haya un producto.
 *
 * El estado termina metido adentro del mensaje de WhatsApp que se manda.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { sellos as marcaDeSello } from "./tinta";
import { Cafe, Helado, Tijera, Brillo, Huella, Pesa, Regalo } from "./iconos";

/* -------------------------------------------------------------------------- */
/*  Rubros                                                                     */
/* -------------------------------------------------------------------------- */

export type RubroId =
  | "cafeteria"
  | "heladeria"
  | "barberia"
  | "peluqueria"
  | "petshop"
  | "gimnasio"
  | "giftcard";

export interface Rubro {
  id: RubroId;
  nombre: string;
  programa: string;
  /** Nombre de comercio de ejemplo. */
  local: string;
  /**
   * Foto del frente del local, para la franja de la tarjeta.
   *
   * Es la misma franja de 3:1 que el producto real pone en la billetera desde
   * hoy, así que la portada muestra la tarjeta que se emite y no una maqueta.
   * Sólo va donde hay una foto de un local que autorizó mostrarla.
   */
  foto?: string;
  fondo: string;
  texto: string;
  /** Si la cara de la tarjeta es la grilla de sellos. */
  esSellos: boolean;
  etiqueta: string;
  valor: string;
  pieEtiqueta: string;
  pieValor: string;
  premio: string;
  Icono: (p: { size?: number; className?: string }) => ReactNode;
}

/**
 * Los pares de color están todos verificados contra AA. El naranja venía en
 * 3,09:1 (#FFF4EC sobre #E8641E), que falla, y quedó en 6,05:1.
 */
export const RUBROS: Rubro[] = [
  {
    id: "cafeteria",
    nombre: "Cafeterías",
    programa: "Sellos",
    local: "Café Martínez",
    foto: "/portada/cafe-martinez.jpg",
    /* El verde de Café Martínez, no el violeta de Fidy: la tarjeta lleva la
       marca del comercio, no la nuestra. Blanco encima da 11,4:1. */
    fondo: "#14402F",
    texto: "#EAF6F0",
    esSellos: true,
    etiqueta: "SELLOS",
    valor: "",
    pieEtiqueta: "TE FALTAN",
    pieValor: "",
    premio: "un café de regalo",
    Icono: Cafe,
  },
  {
    id: "heladeria",
    nombre: "Heladerías",
    programa: "Sellos",
    local: "Heladería Vía Láctea",
    foto: "/portada/heladeria.jpg",
    fondo: "#ad3300",
    texto: "#FFF6EF",
    esSellos: true,
    etiqueta: "SELLOS",
    valor: "",
    pieEtiqueta: "TE FALTAN",
    pieValor: "",
    premio: "un cuarto kilo",
    Icono: Helado,
  },
  {
    id: "barberia",
    nombre: "Barberías",
    programa: "Abono mensual",
    local: "Barbería Nueve",
    foto: "/portada/barberia.jpg",
    fondo: "#141414",
    texto: "#F0E6D2",
    esSellos: false,
    etiqueta: "PLAN",
    valor: "Corte libre",
    pieEtiqueta: "USADOS ESTE MES",
    pieValor: "2 de 4",
    premio: "cuatro cortes por mes",
    Icono: Tijera,
  },
  {
    id: "peluqueria", nombre: "Peluquerías", programa: "Puntos",
    local: "Peluquería Brillo", fondo: "#4B245E", texto: "#FFF6EF",
    esSellos: false, etiqueta: "PUNTOS", valor: "480",
    pieEtiqueta: "TU PRÓXIMO PREMIO", pieValor: "A los 600 puntos",
    premio: "un tratamiento de regalo", Icono: Brillo,
  },
  {
    id: "petshop", nombre: "Pet shops", programa: "Cashback",
    local: "Pet Shop Huellas", fondo: "#174D4A", texto: "#EAF6F0",
    esSellos: false, etiqueta: "SALDO A FAVOR", valor: "$1.200",
    pieEtiqueta: "POR CADA COMPRA", pieValor: "5% de devolución",
    premio: "saldo para tu próxima compra", Icono: Huella,
  },
  {
    id: "gimnasio", nombre: "Gimnasios", programa: "Descuentos por nivel",
    local: "Gimnasio Impulso", fondo: "#27364C", texto: "#F0E6D2",
    esSellos: false, etiqueta: "TU NIVEL", valor: "Oro",
    pieEtiqueta: "TU BENEFICIO", pieValor: "10% de descuento",
    premio: "descuentos según tu nivel", Icono: Pesa,
  },
  {
    id: "giftcard", nombre: "Gift card", programa: "Saldo de regalo",
    local: "Tu tienda", fondo: "#653047", texto: "#FFF6EF",
    esSellos: false, etiqueta: "SALDO DISPONIBLE", valor: "$15.000",
    pieEtiqueta: "PARA DISFRUTAR", pieValor: "En tus próximas compras",
    premio: "elegir tu propio regalo", Icono: Regalo,
  },
];

export const TOTAL_SELLOS = 10;

/* -------------------------------------------------------------------------- */
/*  Estado compartido                                                          */
/* -------------------------------------------------------------------------- */

interface Estado {
  /** Marca de tiempo con la que se dibujan las fechas, fijada por el servidor. */
  hoy: number;
  sellos: number;
  rubro: Rubro;
  nombreLocal: string;
  color: string;
  /** Índice del último sello puesto, para animar sólo ese. */
  ultimo: number | null;
  premiado: boolean;
  sellar: () => void;
  elegirRubro: (id: RubroId) => void;
  setNombreLocal: (v: string) => void;
  setColor: (v: string) => void;
}

const Ctx = createContext<Estado | null>(null);

export function usePortada(): Estado {
  const c = useContext(Ctx);
  if (!c) throw new Error("usePortada fuera de PortadaProvider");
  return c;
}

export function PortadaProvider({
  children,
  hoy,
}: {
  children: ReactNode;
  /** ISO de "ahora", calculado en el servidor. Ver fechaDeSello(). */
  hoy: string;
}) {
  // Arranca en tres para que la grilla no esté vacía: una tarjeta en cero no
  // muestra de qué se trata, y el visitante tiene que apretar siete veces para
  // llegar al premio en vez de diez.
  const [sellos, setSellos] = useState(3);
  const [rubroId, setRubroId] = useState<RubroId>("cafeteria");
  const [nombreLocal, setNombreLocal] = useState("");
  const [ultimo, setUltimo] = useState<number | null>(null);

  const rubro = useMemo(
    () => RUBROS.find((r) => r.id === rubroId) ?? RUBROS[0],
    [rubroId]
  );

  const [color, setColor] = useState(rubro.fondo);
  const colorTocado = useRef(false);

  // Cambiar de rubro arrastra el color del rubro, salvo que el visitante ya
  // haya elegido uno a mano en el cierre: ahí manda el suyo.
  useEffect(() => {
    if (!colorTocado.current) setColor(rubro.fondo);
  }, [rubro]);

  /*
   * Las fotos de los otros rubros, bajadas de antemano.
   *
   * Sin esto la foto empieza a bajarse recién cuando el visitante toca el
   * rubro, así que ve un hueco del tamaño de la franja hasta que llega. Con
   * mala señal ese hueco dura lo suficiente como para parecer un error.
   *
   * Va después del primer pintado y con `new Image()`: no toca el árbol, no
   * mueve nada de sitio, y el navegador las trae con prioridad baja mientras
   * el visitante lee el encabezado.
   */
  useEffect(() => {
    for (const r of RUBROS) {
      if (r.foto) new Image().src = r.foto;
    }
  }, []);

  const sellar = useCallback(() => {
    setSellos((n) => {
      const siguiente = n >= TOTAL_SELLOS ? 1 : n + 1;
      setUltimo(siguiente - 1);
      return siguiente;
    });
  }, []);

  const elegirColor = useCallback((v: string) => {
    colorTocado.current = true;
    setColor(v);
  }, []);

  const valor: Estado = {
    hoy: Date.parse(hoy),
    sellos,
    rubro,
    nombreLocal,
    color,
    ultimo,
    premiado: sellos >= TOTAL_SELLOS,
    sellar,
    elegirRubro: setRubroId,
    setNombreLocal,
    setColor: elegirColor,
  };

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

/* -------------------------------------------------------------------------- */
/*  La tarjeta                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * La zona va escrita a mano, y no es un detalle.
 *
 * Sin ella, el servidor formatea en UTC y el navegador en hora argentina, tres
 * horas antes. Cerca de la medianoche eso da dos días distintos para el mismo
 * sello: el HTML dice "5/9", el navegador dibuja "4/9", y React tira un error
 * de hidratación y vuelve a renderizar la página entera.
 */
const DIA = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "numeric",
  timeZone: "America/Argentina/Buenos_Aires",
});

/**
 * Las fechas de los sellos ya dados, hacia atrás desde una fecha de referencia.
 *
 * La referencia la manda el servidor y NO se calcula acá con `new Date()`, por
 * el mismo motivo: entre que el servidor arma el HTML y el navegador lo
 * hidrata pasa tiempo, y si los dos preguntan la hora por separado pueden
 * contestar cosas distintas.
 */
function fechaDeSello(hoy: number, i: number, total: number): string {
  const d = new Date(hoy);
  d.setDate(d.getDate() - (total - 1 - i) * 3);
  return DIA.format(d);
}

export function TarjetaViva({
  inclinada = false,
  ancho = 340,
}: {
  inclinada?: boolean;
  ancho?: number;
}) {
  const { hoy, sellos, rubro, nombreLocal, color, ultimo, premiado } = usePortada();
  const faltan = Math.max(0, TOTAL_SELLOS - sellos);
  const local = nombreLocal.trim() || rubro.local;

  return (
    <div
      className={`tarjeta-viva${inclinada ? " tarjeta-viva-torcida" : ""}${premiado ? " tarjeta-viva-premio" : ""}`}
      style={
        {
          width: ancho,
          background: color,
          color: rubro.texto,
          "--tv-fg": rubro.texto,
        } as React.CSSProperties
      }
    >
      {/* `key` con el rubro: al cambiarlo React reemplaza este bloque y la
          animación de entrada vuelve a correr. Sin la clave, el contenido se
          actualiza en su lugar y no hay nada que animar. */}
      <div className="tv-cambia" key={rubro.id}>
      <div className="tv-cabecera">
        <strong>{local}</strong>
        <div className="tv-contador">
          <span className="tv-rotulo">{rubro.etiqueta}</span>
          <span className="tv-cifra">
            {rubro.esSellos ? `${sellos} de ${TOTAL_SELLOS}` : rubro.valor}
          </span>
        </div>
      </div>

      {/* La franja del local. Va con las mismas proporciones que en la
          billetera: si acá se viera distinta, la portada estaría prometiendo
          una tarjeta que después no es la que se emite. */}
      {rubro.foto && !nombreLocal.trim() && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="tv-foto" src={rubro.foto} alt="" width={340} height={112} />
      )}

      {rubro.esSellos ? (
        <div className="tv-grilla" aria-label={`${sellos} de ${TOTAL_SELLOS} sellos`}>
          {Array.from({ length: TOTAL_SELLOS }).map((_, i) => {
            const dado = i < sellos;
            const marca = marcaDeSello(i);
            return (
              <div key={i} className="tv-celda">
                <span
                  className={`tv-sello${dado ? " tv-sello-dado" : ""}${i === ultimo ? " tv-sello-cae" : ""}`}
                  style={
                    dado
                      ? { transform: `rotate(${marca.rotate}deg)`, opacity: marca.opacity }
                      : undefined
                  }
                />
                <span className="tv-fecha">{dado ? fechaDeSello(hoy, i, sellos) : ""}</span>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="tv-programa">
          <rubro.Icono size={26} />
          <span>{rubro.programa}</span>
        </div>
      )}

      <div className="tv-pie">
        <div>
          <span className="tv-rotulo">CLIENTE</span>
          <span>{nombreLocal.trim() ? "Vos" : "Ana Gómez"}</span>
        </div>
        <div className="tv-pie-der">
          <span className="tv-rotulo">
            {rubro.esSellos ? (premiado ? "PREMIO" : "TE FALTAN") : rubro.pieEtiqueta}
          </span>
          <span>
            {rubro.esSellos
              ? premiado
                ? "Listo"
                : String(faltan)
              : rubro.pieValor}
          </span>
        </div>
      </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  El sello                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * El sello de goma. Al apretarlo cae la tinta sobre la tarjeta.
 *
 * Estaba hecho con dos `div` rectangulares del violeta de la marca, sin sombra
 * ni volumen: en el celular se leía como un borrón violeta y no como un objeto.
 * Ahora es un SVG con la silueta de un sello de verdad —mango de madera,
 * cuello, virola y la plancha de goma— y con la sombra que lo apoya sobre el
 * papel. Un sello es un objeto que todo comerciante tuvo en la mano; si no se
 * reconoce en medio segundo, el gesto de apretarlo no se entiende.
 */
export function BotonSello() {
  const { sellar, premiado, sellos } = usePortada();
  return (
    <button
      type="button"
      className="sello-goma"
      onClick={sellar}
      aria-label={
        premiado
          ? "Volver a empezar la tarjeta"
          : `Sumar un sello. Van ${sellos} de ${TOTAL_SELLOS}`
      }
    >
      <svg viewBox="0 0 120 104" width="112" height="97" aria-hidden="true">
        {/* La sombra en el piso: elipse blanda, no un rectángulo con blur. */}
        <ellipse cx="60" cy="93" rx="44" ry="6" fill="rgba(20,16,32,.2)" />

        {/* Mango de madera. El degradado va de un lado al otro para que se lea
            cilíndrico y no plano. */}
        <defs>
          <linearGradient id="madera" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#8a5a3b" />
            <stop offset="0.32" stopColor="#c08a5e" />
            <stop offset="0.62" stopColor="#9c6841" />
            <stop offset="1" stopColor="#6f472c" />
          </linearGradient>
          <linearGradient id="goma" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="var(--stamp-deep)" />
            <stop offset="0.35" stopColor="var(--stamp)" />
            <stop offset="1" stopColor="var(--stamp-deep)" />
          </linearGradient>
        </defs>

        {/* Perilla. Angosta y alta: la primera versión era un hongo, porque
            tenía casi el mismo ancho que la plancha de abajo. */}
        <path
          d="M48 6c0-3.3 5.4-6 12-6s12 2.7 12 6v20c0 3.3-5.4 6-12 6s-12-2.7-12-6Z"
          fill="url(#madera)"
        />
        {/* Cuello */}
        <path d="M54 30h12v12H54Z" fill="#7d5134" />
        {/* Virola: el anillo metálico que une el mango con la plancha */}
        <rect x="42" y="40" width="36" height="8" rx="3" fill="#b9a48f" />
        {/* Plancha de madera, más fina que antes */}
        <rect x="24" y="47" width="72" height="13" rx="3" fill="url(#madera)" />
        {/* La goma entintada: es la parte que imprime, así que es la que manda.
            Con la madera dominando, el objeto se leía como un mazo. */}
        <rect x="18" y="58" width="84" height="26" rx="5" fill="url(#goma)" />
        {/* Filo de luz arriba de la goma, para separarla de la madera */}
        <rect x="18" y="58" width="84" height="2.5" rx="1.2" fill="rgba(255,255,255,.28)" />
        {/* Y el canto de abajo, más oscuro: es lo que apoya en el papel */}
        <rect x="18" y="79" width="84" height="5" rx="2.5" fill="rgba(0,0,0,.22)" />
      </svg>
    </button>
  );
}

/** El aviso que le llega al cliente. Entra desde arriba al sellar. */
export function BurbujaPush() {
  const { rubro, nombreLocal, sellos, ultimo, premiado } = usePortada();
  const faltan = Math.max(0, TOTAL_SELLOS - sellos);
  const local = nombreLocal.trim() || rubro.local;

  if (ultimo === null) return null;

  return (
    <div className="push" key={sellos} role="status">
      <span className="push-de">{local} · ahora</span>
      <span className="push-texto">
        {premiado
          ? `¡Listo! Ganaste ${rubro.premio}. Canjealo en tu próxima visita.`
          : faltan === 1
            ? "Sumaste un sello. Te falta 1 para tu premio."
            : `Sumaste un sello. Te faltan ${faltan} para tu premio.`}
      </span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  La tira de rubros                                                          */
/* -------------------------------------------------------------------------- */

export function TiraDeRubros() {
  const { rubro, elegirRubro } = usePortada();

  return (
    <div className="tira" role="group" aria-label="Elegí tu rubro">
      {RUBROS.map((r) => (
        <button
          key={r.id}
          type="button"
          aria-pressed={r.id === rubro.id}
          className={`ficha${r.id === rubro.id ? " ficha-activa" : ""}`}
          onClick={() => elegirRubro(r.id)}
        >
          <r.Icono size={20} />
          <span className="ficha-rubro">{r.nombre}</span>
          <span className="ficha-programa">{r.programa}</span>
        </button>
      ))}

    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Poné tu marca                                                              */
/* -------------------------------------------------------------------------- */

const MUESTRAS = RUBROS.map((r) => r.fondo);

export function PoneTuMarca({ waBase }: { waBase: string }) {
  const { nombreLocal, setNombreLocal, color, setColor } = usePortada();

  const mensaje = `Hola! Vi la página. Quiero la tarjeta para ${
    nombreLocal.trim() || "mi local"
  }, en este color: ${color}.`;

  return (
    <div className="marca-form">
      <div className="field">
        <label htmlFor="local">Cómo se llama tu local</label>
        <input
          id="local"
          value={nombreLocal}
          onChange={(e) => setNombreLocal(e.target.value.slice(0, 28))}
          placeholder="Café Rivadavia"
          autoComplete="off"
        />
      </div>

      <div className="field">
        <label htmlFor="color">El color de tu marca</label>
        <div className="muestras">
          {MUESTRAS.map((c) => (
            <button
              key={c}
              type="button"
              className={`muestra${c === color ? " muestra-activa" : ""}`}
              style={{ background: c }}
              onClick={() => setColor(c)}
              aria-label={`Color ${c}`}
            />
          ))}
          <input
            id="color"
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            aria-label="Elegir otro color"
          />
        </div>
      </div>

      <a className="btn-ember btn-ember-claro" href={`${waBase}${encodeURIComponent(mensaje)}`}>
        Quiero esta tarjeta
      </a>
    </div>
  );
}
