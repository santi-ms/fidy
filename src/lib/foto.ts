/**
 * La foto del comercio: procesarla, guardarla y saber su dirección.
 *
 * Es la franja de 3:1 que se ve en la tarjeta, debajo del nombre del local.
 * Google la llama heroImage y Apple la llama strip, pero es el mismo lugar y
 * casi la misma proporción, así que una sola foto sirve para las dos.
 *
 *   Google hero       1032 x 336   (3,07:1)
 *   Apple strip @3x   1125 x 369   (3,05:1)
 *   Apple strip @2x    750 x 246
 *
 * Se guarda una sola vez, en la medida más grande, y las otras se derivan al
 * pedido. Guardar tres copias sería tres veces el espacio y tres cosas que se
 * pueden desincronizar cuando el comercio cambia la foto.
 */

import sharp from "sharp";
import { sql } from "./db";
import { publicEnv } from "./env";

/** El original que se guarda: la más grande de las tres. */
export const MASTER = { width: 1125, height: 369 } as const;

/** Lo que acepta el formulario antes de tocar sharp. */
export const MAX_SUBIDA = 8 * 1024 * 1024;
export const TIPOS_ACEPTADOS = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];

/**
 * Recorta y comprime la foto que subió el comercio.
 *
 * `fit: "cover"` con `position: "attention"` en vez del centro: sharp busca la
 * zona de mayor contraste y recorta alrededor. En una foto de un mostrador
 * sacada con el celular, el centro geométrico suele ser una pared vacía; la
 * zona de atención es la vidriera, el mostrador o la persona.
 *
 * `rotate()` sin argumentos aplica la orientación EXIF antes de recortar. Sin
 * eso, una foto sacada con el celular de costado entra rotada 90 grados y el
 * recorte sale de una franja vertical del techo.
 */
export async function procesarFoto(entrada: Buffer): Promise<Buffer> {
  return sharp(entrada)
    .rotate()
    .resize({
      width: MASTER.width,
      height: MASTER.height,
      fit: "cover",
      position: "attention",
    })
    .jpeg({ quality: 82, progressive: true, mozjpeg: true })
    .toBuffer();
}

/** Guarda la foto y devuelve la versión nueva, que es la que va en la URL. */
export async function guardarFoto(businessId: string, jpeg: Buffer): Promise<number> {
  const filas = (await sql()`
    update businesses
       set hero_blob = ${jpeg},
           hero_mime = 'image/jpeg',
           hero_version = hero_version + 1
     where id = ${businessId}
     returning hero_version
  `) as Array<{ hero_version: number }>;
  return filas[0]?.hero_version ?? 0;
}

export async function borrarFoto(businessId: string): Promise<void> {
  // La versión NO se reinicia: si el comercio borra la foto y sube otra, la
  // dirección tiene que seguir siendo nueva o Google devuelve la vieja de su
  // caché.
  await sql()`
    update businesses
       set hero_blob = null, hero_mime = null, hero_version = hero_version + 1
     where id = ${businessId}
  `;
}

export interface FotoGuardada {
  blob: Buffer;
  mime: string;
}

export async function leerFoto(slug: string): Promise<FotoGuardada | null> {
  const filas = (await sql()`
    select hero_blob, hero_mime from businesses
     where slug = ${slug} and hero_blob is not null
     limit 1
  `) as Array<{ hero_blob: Buffer | Uint8Array; hero_mime: string | null }>;

  const f = filas[0];
  if (!f) return null;
  return { blob: Buffer.from(f.hero_blob), mime: f.hero_mime ?? "image/jpeg" };
}

/**
 * La dirección pública de la foto, o null si el comercio no subió ninguna.
 *
 * Tiene que ser absoluta porque los que la descargan son los servidores de
 * Google y de Apple, no el navegador del cliente.
 */
export function urlFoto(
  business: {
    slug: string;
    hero_version?: number | null;
    hero_mime?: string | null;
    hero_url?: string | null;
  },
  medida: "google" | "apple2x" | "apple3x" = "google"
): string | null {
  // Se mira el mime y NO la versión. La versión sigue subiendo cuando el
  // comercio borra la foto —tiene que subir, o la próxima que suba se la come
  // el caché de Google— así que un comercio que borró la suya queda con
  // versión 3 y sin imagen. Mirando la versión, esta función devolvía una
  // dirección que daba 404, y Google rechazaba la clase entera con un
  // "Image cannot be loaded" que no explica nada.
  if (business.hero_mime) {
    const v = business.hero_version ?? 0;
    return `${publicEnv.siteUrl}/api/foto/${business.slug}/${v}-${medida}.jpg`;
  }
  // Compatibilidad: los comercios cargados a mano pueden tener una URL externa.
  return business.hero_url || null;
}

/** Las medidas que se sirven, derivadas del original. */
export const MEDIDAS = {
  google: { width: 1032, height: 336 },
  apple2x: { width: 750, height: 246 },
  apple3x: { width: 1125, height: 369 },
} as const;

export type Medida = keyof typeof MEDIDAS;

export function esMedida(x: string): x is Medida {
  return x === "google" || x === "apple2x" || x === "apple3x";
}

/** Deriva una medida del original guardado. */
export async function derivar(master: Buffer, medida: Medida): Promise<Buffer> {
  const m = MEDIDAS[medida];
  // El original ya está en 1125x369, así que esto es sólo un reescalado: no
  // vuelve a recortar y no puede correr el encuadre que eligió el comercio.
  if (m.width === MASTER.width && m.height === MASTER.height) return master;
  return sharp(master).resize(m.width, m.height, { fit: "fill" }).jpeg({ quality: 82 }).toBuffer();
}
