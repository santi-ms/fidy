/**
 * El color de la tarjeta.
 *
 * El comercio elige UNO solo: el fondo. El color del texto se calcula.
 *
 * Antes se guardaban los dos y el dueño podía elegir ambos, y eso producía dos
 * problemas al mismo tiempo. El primero es obvio: amarillo con texto blanco es
 * una tarjeta que no se lee, y el que la elige no se da cuenta hasta que un
 * cliente le dice que no ve nada. El segundo es peor porque es silencioso:
 * Apple nunca usó el color guardado —siempre calculó el suyo— así que un
 * comercio con fondo claro y texto blanco veía texto blanco en la página web y
 * texto negro en el pase del iPhone. Dos tarjetas distintas para el mismo
 * local.
 *
 * Con un solo control las dos cosas desaparecen. El costo es que un comercio no
 * puede elegir una combinación ilegible, que no es un costo.
 */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

const HEX = /^#?([0-9a-f]{6})$/i;

export function esHex(x: string): boolean {
  return HEX.test(x.trim());
}

export function normalizarHex(x: string): string | null {
  const m = HEX.exec(x.trim());
  return m ? `#${m[1].toUpperCase()}` : null;
}

export function aRgb(hex: string): Rgb {
  const c = hex.replace("#", "");
  return {
    r: parseInt(c.slice(0, 2), 16),
    g: parseInt(c.slice(2, 4), 16),
    b: parseInt(c.slice(4, 6), 16),
  };
}

/**
 * Luminancia relativa según WCAG. Es la misma fórmula que usa cualquier medidor
 * de contraste, con la corrección de gamma incluida: sin ella, un amarillo puro
 * y un azul puro dan parecido, y de ahí salen las tarjetas ilegibles.
 */
export function luminancia(c: Rgb): number {
  const canal = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * canal(c.r) + 0.7152 * canal(c.g) + 0.0722 * canal(c.b);
}

/** Relación de contraste WCAG entre dos colores. Va de 1 a 21. */
export function contraste(a: string, b: string): number {
  const la = luminancia(aRgb(a));
  const lb = luminancia(aRgb(b));
  const [alta, baja] = la > lb ? [la, lb] : [lb, la];
  return (alta + 0.05) / (baja + 0.05);
}

/**
 * Los dos colores de texto posibles.
 *
 * El oscuro es casi negro puro y no un gris carbón. Cada punto de contraste
 * cuenta: con tonos medios —un turquesa como #228877, por ejemplo— ni el blanco
 * ni el oscuro llegan holgados, así que no hay margen para elegir un negro
 * "más lindo".
 */
export const BLANCO = "#FFFFFF";
export const NEGRO = "#0B0A09";

/** El mínimo de WCAG para texto normal. Las etiquetas de la tarjeta son de 12px. */
export const MINIMO_AA = 4.5;

export function textoLegible(fondo: string): string {
  return contraste(fondo, BLANCO) >= contraste(fondo, NEGRO) ? BLANCO : NEGRO;
}

/**
 * ¿Ese fondo llega al mínimo con la mejor de las dos opciones?
 *
 * Hay una franja de tonos medios donde no llega ninguna: son los colores cuya
 * luminancia queda justo entre medio, típicamente turquesas, verdes musgo y
 * violetas medios. Con esos, la tarjeta se lee pero no cumple el mínimo para
 * texto chico.
 *
 * No se corrige por las nuestras. Corregirlo significaría oscurecerle el color
 * al comercio sin avisarle, y ese color puede ser el de su marca, el de su
 * cartel y el de sus bolsas. Se le dice, y decide él.
 */
export function contrasteSuficiente(fondo: string): boolean {
  return contraste(fondo, textoLegible(fondo)) >= MINIMO_AA;
}

/**
 * El mismo color, corrido lo mínimo indispensable para que llegue al mínimo.
 *
 * Se ofrece como sugerencia en el panel —"¿querés este otro, que se lee
 * mejor?"— y nunca se aplica solo. Camina de a un uno por ciento hacia el
 * blanco o hacia el negro, el lado que ya estaba ganando, así que el resultado
 * es reconociblemente el mismo color.
 */
export function corregirContraste(fondo: string): string {
  if (contrasteSuficiente(fondo)) return fondo;

  const c = aRgb(fondo);
  // Si el texto va en blanco, el fondo tiene que oscurecerse; si va en negro,
  // aclararse. Al revés se aleja del mínimo en vez de acercarse.
  const haciaNegro = textoLegible(fondo) === BLANCO;
  const destino: Rgb = haciaNegro ? { r: 0, g: 0, b: 0 } : { r: 255, g: 255, b: 255 };

  for (let paso = 1; paso <= 100; paso++) {
    const t = paso / 100;
    const mezcla: Rgb = {
      r: Math.round(c.r + (destino.r - c.r) * t),
      g: Math.round(c.g + (destino.g - c.g) * t),
      b: Math.round(c.b + (destino.b - c.b) * t),
    };
    const hex =
      "#" +
      [mezcla.r, mezcla.g, mezcla.b]
        .map((v) => v.toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase();
    if (contrasteSuficiente(hex)) return hex;
  }
  return fondo;
}

/**
 * Colores sugeridos.
 *
 * Todos oscuros o medios a propósito, y ninguno es un color puro de rueda
 * cromática. Un fondo claro deja el texto en negro, que se ve bien, pero en la
 * billetera esa tarjeta desaparece: la lista de Google y de Apple es blanca, y
 * una tarjeta blanca sobre fondo blanco no se distingue de las de al lado. El
 * mostrador es el otro motivo: al lado de la caja hay luz de tubo y la pantalla
 * se ve mal, y los tonos saturados aguantan mejor eso que los pasteles.
 *
 * Se ofrecen igual dos claros al final, porque hay rubros —panadería, heladería
 * y toda pastelería— donde el dueño va a querer uno y decírselo que no sería
 * decidir por él.
 */
export const SUGERIDOS: Array<{ hex: string; nombre: string }> = [
  { hex: "#241633", nombre: "Violeta tinta" },
  { hex: "#1B4332", nombre: "Verde monte" },
  { hex: "#7F1D1D", nombre: "Bordó" },
  { hex: "#1E3A8A", nombre: "Azul noche" },
  { hex: "#92400E", nombre: "Cuero" },
  { hex: "#1C1A17", nombre: "Negro carbón" },
  { hex: "#0F766E", nombre: "Verde agua" },
  { hex: "#831843", nombre: "Ciruela" },
  { hex: "#E8D5B7", nombre: "Crema" },
  { hex: "#F4C7C3", nombre: "Rosa viejo" },
];

/**
 * Si el color se pierde en la lista de la billetera.
 *
 * No es un error, es una advertencia: la lista de tarjetas de Google y de Apple
 * es blanca, así que un fondo muy claro deja la tarjeta sin borde visible. El
 * comercio tiene que poder elegirlo igual —una panadería quiere su crema— pero
 * enterándose antes y no por un cliente.
 */
export function sePierdeEnLaLista(fondo: string): boolean {
  return contraste(fondo, BLANCO) < 1.35;
}
