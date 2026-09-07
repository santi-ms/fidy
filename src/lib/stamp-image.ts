/**
 * Generador de la grilla de sellos.
 *
 * Ni Google Wallet ni Apple Wallet tienen un concepto nativo de "tarjeta de
 * sellos". La grilla de 7-de-10 que ve el cliente es una imagen que generamos
 * acá y adjuntamos a la tarjeta:
 *
 *   · Google Wallet → heroImage   (3:1, 1032x336 recomendado)
 *   · Apple Wallet  → strip.png   (storeCard: 375x123 pt, o sea 1125x369 @3x)
 *
 * Se dibuja como SVG y se rasteriza con sharp. Deliberadamente NO usa texto:
 * el renderizador de SVG de sharp depende de las fuentes del sistema, que en
 * un entorno serverless no están garantizadas. Todo lo que ves son formas.
 * Los números ("Te faltan 3") van en los campos nativos de la tarjeta, que sí
 * usan la tipografía del sistema operativo y se ven mucho mejor.
 */

import sharp from "sharp";
import { ICON_PATHS, type StampIcon } from "./sellos";
import { contraste, NEGRO } from "./colores";

// El tipo y los trazos viven en ./sellos, que no importa sharp: así el
// selector del panel puede usarlos sin arrastrar un módulo nativo al navegador.
export type { StampIcon } from "./sellos";

export interface StampGridOptions {
  /** Sellos ya ganados. */
  earned: number;
  /** Sellos necesarios para el premio. */
  total: number;
  /** Color de fondo de la tarjeta (hex). */
  background: string;
  /** Color del sello ganado (hex). Por defecto se deriva del fondo. */
  accent?: string;
  /** Ícono dentro del sello ganado. */
  icon?: StampIcon;
  /** Ancho en píxeles. */
  /**
   * Dibujar la grilla PARA IR ENCIMA DE UNA FOTO.
   *
   * Cambia dos cosas: el fondo deja de ser el color de la marca y pasa a ser un
   * velo negro semitransparente, y los sellos se fuerzan a blanco. Lo segundo
   * es lo importante: normalmente el contraste se calcula contra el color de
   * la marca, pero con una foto atrás ese color ya no es lo que está detrás de
   * los sellos. Una foto de un mostrador con madera clara y otra de una noche
   * en la vereda tienen luminancias opuestas, así que la única forma de que la
   * grilla se lea SIEMPRE es oscurecer la foto y poner los sellos en blanco.
   */
  sobreFoto?: boolean;
  /** Cuánto se oscurece la foto. 0 nada, 1 negro. */
  velo?: number;
  width?: number;
  /** Alto en píxeles. */
  height?: number;
  /**
   * Alto de la franja central donde se dibuja la grilla.
   *
   * Google cambió el hero de tarjeta a 1032x812 (5:4), pero el layout anterior
   * lo mostraba como una franja de 1032x336 (3:1) recortada al centro, y
   * conviven los dos mientras se hace el rediseño. Dibujando dentro de una
   * franja central angosta, la grilla se ve entera en ambos casos.
   */
  safeBand?: number;
}

/* -------------------------------------------------------------------------- */
/*  Utilidades de color                                                        */
/* -------------------------------------------------------------------------- */

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function parseHex(hex: string): Rgb {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.padEnd(6, "0").slice(0, 6);
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

function toHex({ r, g, b }: Rgb): string {
  const h = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

function mix(a: Rgb, b: Rgb, amount: number): Rgb {
  return {
    r: a.r + (b.r - a.r) * amount,
    g: a.g + (b.g - a.g) * amount,
    b: a.b + (b.b - a.b) * amount,
  };
}

/** Luminancia relativa (WCAG). Sirve para decidir si el fondo es claro u oscuro. */
function luminance({ r, g, b }: Rgb): number {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/* -------------------------------------------------------------------------- */
/*  Íconos (paths en una caja de 24x24, centrada en el origen tras traducir)   */
/* -------------------------------------------------------------------------- */



/* -------------------------------------------------------------------------- */
/*  Layout                                                                     */
/* -------------------------------------------------------------------------- */

/** Decide filas y columnas para que la grilla no quede ni apretada ni desierta. */
export function gridLayout(total: number): { rows: number; cols: number } {
  if (total <= 6) return { rows: 1, cols: total };
  if (total <= 12) return { rows: 2, cols: Math.ceil(total / 2) };
  if (total <= 24) return { rows: 3, cols: Math.ceil(total / 3) };
  return { rows: 4, cols: Math.ceil(total / 4) };
}

/* -------------------------------------------------------------------------- */
/*  SVG                                                                        */
/* -------------------------------------------------------------------------- */

export function stampGridSvg(opts: StampGridOptions): string {
  const {
    earned,
    total,
    background,
    icon = "circle",
    width = 1032,
    height = 336,
  } = opts;

  const sobreFoto = opts.sobreFoto ?? false;
  const velo = opts.velo ?? 0.55;

  const bg = parseHex(background);
  // Con foto atrás el fondo efectivo es el velo negro, no el color de la marca.
  const isDark = sobreFoto ? true : luminance(bg) < 0.45;

  // Blanco sobre fondo oscuro, negro sobre fondo claro: siempre contrasta.
  const contrast: Rgb = isDark ? { r: 255, g: 255, b: 255 } : { r: 0, g: 0, b: 0 };
  const accent = opts.accent ? parseHex(opts.accent) : contrast;

  const filled = toHex(accent);
  const emptyFill = toHex(mix(bg, contrast, isDark ? 0.12 : 0.08));
  const emptyStroke = toHex(mix(bg, contrast, isDark ? 0.28 : 0.22));

  /*
   * Los sellos que faltan, cuando hay foto atrás.
   *
   * Los colores de arriba se mezclan contra el color de la marca, que es lo que
   * hay detrás cuando NO hay foto. Con foto, detrás hay un velo negro sobre una
   * imagen cualquiera, y una marca violeta oscura daba círculos violeta oscuro
   * sobre negro: invisibles. Lo único que contrasta contra cualquier foto
   * oscurecida es blanco translúcido, así que van con opacidad en vez de con un
   * color mezclado.
   */
  const vacio = sobreFoto
    ? { fill: "#ffffff", fillOp: 0.16, stroke: "#ffffff", strokeOp: 0.55 }
    : { fill: emptyFill, fillOp: 1, stroke: emptyStroke, strokeOp: 1 };
  /*
   * El ícono "cala" el sello: se dibuja con el color de la marca adentro del
   * círculo relleno, como si fuera un troquel.
   *
   * Eso funciona mientras la marca sea oscura, que es el caso de casi todas.
   * Con una marca clara —una panadería en crema, una heladería en rosa— el
   * círculo relleno es blanco y el ícono queda crema sobre blanco: la taza
   * desaparece y el sello parece un punto. Por eso se comprueba el contraste
   * contra el propio relleno y, si no llega, el ícono va en negro.
   */
  const iconTentativo = toHex(mix(accent, bg, 0.82));
  const iconColor = contraste(iconTentativo, filled) >= 2.2 ? iconTentativo : NEGRO;

  const done = Math.max(0, Math.min(total, Math.floor(earned)));
  const { rows, cols } = gridLayout(total);

  // La grilla se dibuja dentro de una franja centrada verticalmente, para que
  // sobreviva tanto al lienzo 5:4 como al recorte 3:1.
  const band = Math.min(opts.safeBand ?? height, height);
  const bandTop = (height - band) / 2;

  // Geometría: el radio sale del espacio disponible, con un tope para que
  // una tarjeta de 3 sellos no muestre tres lunas gigantes.
  const padX = width * 0.055;
  const padY = band * 0.11;
  const cellW = (width - padX * 2) / cols;
  const cellH = (band - padY * 2) / rows;
  const radius = Math.min(cellW, cellH) * 0.36;

  const circles: string[] = [];

  for (let i = 0; i < total; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;

    // Última fila incompleta: se centra en vez de quedar alineada a la izquierda.
    const itemsInRow = row === rows - 1 ? total - row * cols : cols;
    const rowOffset = ((cols - itemsInRow) * cellW) / 2;

    const cx = padX + rowOffset + cellW * col + cellW / 2;
    const cy = bandTop + padY + cellH * row + cellH / 2;
    const isDone = i < done;

    if (isDone) {
      circles.push(
        `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${radius.toFixed(1)}" fill="${filled}"/>`
      );
      if (icon !== "circle") {
        // El path viene en una caja de 24x24: lo escalamos y centramos.
        const s = (radius * 1.35) / 24;
        const tx = cx - 12 * s;
        const ty = cy - 12 * s;
        circles.push(
          `<g transform="translate(${tx.toFixed(1)} ${ty.toFixed(1)}) scale(${s.toFixed(4)})">` +
            `<path d="${ICON_PATHS[icon]}" fill="${iconColor}"/></g>`
        );
      }
    } else {
      circles.push(
        `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${radius.toFixed(1)}" ` +
          `fill="${vacio.fill}" fill-opacity="${vacio.fillOp}" ` +
          `stroke="${vacio.stroke}" stroke-opacity="${vacio.strokeOp}" ` +
          `stroke-width="${(radius * 0.09).toFixed(2)}" ` +
          `stroke-dasharray="${(radius * 0.5).toFixed(1)} ${(radius * 0.36).toFixed(1)}"/>`
      );
    }
  }

  // Sobre foto el SVG va ENCIMA de la imagen, así que el rectángulo no puede
  // tapar: oscurece, y sólo la banda donde está la foto. El resto queda
  // transparente para que se vea el color de la marca del lienzo de abajo.
  const fondo = sobreFoto
    ? `<rect x="0" y="${bandTop.toFixed(1)}" width="${width}" height="${band.toFixed(1)}" fill="#000" opacity="${velo}"/>`
    : `<rect width="${width}" height="${height}" fill="${background}"/>`;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    fondo,
    circles.join(""),
    `</svg>`,
  ].join("");
}

/* -------------------------------------------------------------------------- */
/*  Rasterizado                                                                */
/* -------------------------------------------------------------------------- */

/** PNG de la grilla de sellos. */
export async function stampGridPng(opts: StampGridOptions): Promise<Buffer> {
  const svg = stampGridSvg(opts);
  return sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
}

/**
 * La grilla de sellos ENCIMA de la foto del comercio.
 *
 * Es la franja completa: la foto de fondo, un velo negro para que los sellos se
 * lean, y los sellos arriba. Se resuelve en una sola pasada de sharp.
 *
 * Si la foto viene rota o sharp no la puede abrir, se cae a la grilla de
 * siempre en vez de romper: una tarjeta sin foto se ve bien, una tarjeta sin
 * franja se ve rota.
 */
export async function stampGridSobreFoto(
  opts: StampGridOptions & { foto: Buffer }
): Promise<Buffer> {
  const { foto, ...grilla } = opts;
  const width = grilla.width ?? 1032;
  const height = grilla.height ?? 336;

  /*
   * La foto se recorta a LA BANDA VISIBLE, no al lienzo.
   *
   * El hero de Google es un lienzo de 1032x812 del que el layout viejo sólo
   * muestra la franja central de 336. Recortando la foto al lienzo entero, lo
   * que terminaba viéndose era el tercio del medio de un recorte 5:4: una
   * porción impredecible de la foto que el comercio eligió. Una foto de un
   * mostrador quedaba mostrando la ventana del fondo.
   *
   * Recortándola directamente a 1032x336, el comercio ve exactamente lo que
   * eligió, y el sobrante del lienzo queda del color de su marca. En Apple la
   * banda ES todo el lienzo, así que esto no cambia nada ahí.
   */
  const band = Math.min(grilla.safeBand ?? height, height);
  const bandTop = Math.round((height - band) / 2);

  const svg = Buffer.from(stampGridSvg({ ...grilla, sobreFoto: true }));

  try {
    const banda = await sharp(foto)
      .rotate()
      .resize(width, Math.round(band), { fit: "cover", position: "attention" })
      .toBuffer();

    return await sharp({
      create: {
        width,
        height,
        channels: 4,
        background: grilla.background || "#111111",
      },
    })
      .composite([
        { input: banda, top: bandTop, left: 0 },
        { input: svg, top: 0, left: 0 },
      ])
      .png({ compressionLevel: 9 })
      .toBuffer();
  } catch (err) {
    console.error("[sellos] no se pudo componer sobre la foto:", err);
    return stampGridPng(grilla);
  }
}

/* -------------------------------------------------------------------------- */
/*  Medidas de cada plataforma                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Hero de Google Wallet.
 *
 * Las guías de marca vigentes piden 1032x812 (5:4). El número que circula por
 * todos lados, 1032x336 (3:1), es el spec anterior: sigue vivo en el layout
 * viejo, que recorta el centro. Por eso generamos el lienzo grande y metemos
 * la grilla en una franja central de 336, que es lo que sobrevive al recorte.
 */
export const HERO_GOOGLE = { width: 1032, height: 812, safeBand: 336 } as const;

/** strip.png de Apple para storeCard, a 3x. */
export const STRIP_APPLE_3X = { width: 1125, height: 369 } as const;
export const STRIP_APPLE_2X = { width: 750, height: 246 } as const;

/** Grilla lista para el heroImage de Google Wallet. */
export function stampGridForGoogle(
  o: Omit<StampGridOptions, "width" | "height" | "safeBand">
): Promise<Buffer> {
  return stampGridPng({ ...o, ...HERO_GOOGLE });
}

/** Grilla lista para el strip.png de Apple Wallet (@3x). */
export function stampGridForApple(
  o: Omit<StampGridOptions, "width" | "height" | "safeBand">
): Promise<Buffer> {
  return stampGridPng({ ...o, ...STRIP_APPLE_3X });
}
