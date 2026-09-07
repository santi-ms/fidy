/**
 * Imágenes del bundle .pkpass.
 *
 * Apple exige `icon.png` sí o sí. Si falta, el iPhone se niega a abrir la
 * tarjeta y no da ningún motivo: es de los errores más difíciles de
 * diagnosticar, así que acá siempre generamos un icono, aunque el comercio no
 * haya cargado logo.
 *
 * Medidas oficiales, en puntos (se multiplican por 2 y por 3):
 *   icon   29 x 29
 *   logo  160 x 50
 *   strip 375 x 123   (storeCard con campos debajo del strip)
 */

import sharp from "sharp";
import { textoLegible } from "./colores";

const CACHE = new Map<string, Buffer>();

/* -------------------------------------------------------------------------- */
/*  Descarga                                                                   */
/* -------------------------------------------------------------------------- */

async function fetchImage(url: string): Promise<Buffer | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    // Un logo de más de 8 MB es un error de carga, no un logo.
    if (buf.length > 8 * 1024 * 1024) return null;
    return buf;
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/*  Icono                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Icono cuadrado. Si hay logo, lo recorta centrado sobre el color de marca;
 * si no, dibuja la inicial del comercio.
 */
export async function makeIcon(size: number, opts: AssetInput): Promise<Buffer> {
  const key = `icon:${size}:${opts.source ? opts.source.length : (opts.logoUrl ?? "")}:${opts.name}:${opts.background}`;
  const hit = CACHE.get(key);
  if (hit) return hit;

  let out: Buffer;

  const source = opts.source ?? (opts.logoUrl ? await fetchImage(opts.logoUrl) : null);

  if (source) {
    out = await sharp(source)
      .resize(size, size, {
        fit: "contain",
        background: opts.background,
      })
      .flatten({ background: opts.background })
      .png()
      .toBuffer();
  } else {
    // Sin logo: cuadrado de marca con la inicial. Se dibuja como SVG con la
    // letra convertida a formas simples no: usamos texto, y si la fuente no
    // está disponible sharp igual produce el fondo, que es suficiente para
    // cumplir el requisito de Apple.
    const initial = (opts.name.trim()[0] ?? "?").toUpperCase();
    const fg = readable(opts.background);
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">` +
      `<rect width="${size}" height="${size}" fill="${opts.background}"/>` +
      `<text x="50%" y="50%" dy="0.35em" text-anchor="middle" ` +
      `font-family="sans-serif" font-weight="700" font-size="${Math.round(size * 0.56)}" ` +
      `fill="${fg}">${escapeXml(initial)}</text></svg>`;
    out = await sharp(Buffer.from(svg)).png().toBuffer();
  }

  CACHE.set(key, out);
  return out;
}

/* -------------------------------------------------------------------------- */
/*  Logo                                                                       */
/* -------------------------------------------------------------------------- */

/** Logo rectangular para la cabecera. Se ajusta sin recortar. */
export async function makeLogo(
  width: number,
  height: number,
  opts: AssetInput
): Promise<Buffer | undefined> {
  if (!opts.source && !opts.logoUrl) return undefined;

  const key = `logo:${width}x${height}:${opts.source ? opts.source.length : opts.logoUrl}`;
  const hit = CACHE.get(key);
  if (hit) return hit;

  const source = opts.source ?? (opts.logoUrl ? await fetchImage(opts.logoUrl) : null);
  if (!source) return undefined;

  const out = await sharp(source)
    .resize(width, height, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();

  CACHE.set(key, out);
  return out;
}

/* -------------------------------------------------------------------------- */
/*  Set completo para el bundle                                                */
/* -------------------------------------------------------------------------- */

export interface AssetInput {
  /**
   * Los bytes del logo, si el comercio lo subió.
   *
   * Va por acá y no por URL a propósito: bajarlo por HTTP significaría que una
   * función nuestra le pida una imagen a otra función nuestra, con la latencia
   * y el modo de falla que eso trae, para leer algo que ya tenemos en la base.
   * `logoUrl` queda para los comercios viejos, que apuntan a una imagen ajena.
   */
  source?: Buffer | null;
  logoUrl?: string | null;
  name: string;
  background: string;
}

/** Todas las resoluciones que necesita una storeCard. */
export async function passImages(input: AssetInput) {
  const [icon, icon2x, icon3x, logo, logo2x, logo3x] = await Promise.all([
    makeIcon(29, input),
    makeIcon(58, input),
    makeIcon(87, input),
    makeLogo(160, 50, input),
    makeLogo(320, 100, input),
    makeLogo(480, 150, input),
  ]);

  return { icon, icon2x, icon3x, logo, logo2x, logo3x };
}

/* -------------------------------------------------------------------------- */
/*  Utilidades                                                                 */
/* -------------------------------------------------------------------------- */

function readable(hex: string): string {
  // Era la tercera copia de esta cuenta en el proyecto. Ahora hay una sola, en
  // src/lib/colores.ts, y la usan el panel, el cartel, la página de la tarjeta,
  // el pase de Apple y esto.
  return textoLegible(hex);
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
