/**
 * El logo del comercio.
 *
 * Todo este archivo existe por una sola frase de las guías de Google:
 *
 *     "The logo is displayed in a circular mask."
 *
 * O sea que el logo NO se muestra como lo subió el comercio. Google lo mete en
 * un círculo y recorta lo que sobra. Una marca con el nombre escrito de punta a
 * punta —"PANADERÍA SAN CAYETANO"— pierde la primera y la última sílaba, y el
 * dueño se entera cuando un cliente le pregunta qué dice ahí.
 *
 * De ahí las dos cosas que hace este archivo y que no haría un simple
 * `resize()`:
 *
 *   1. El logo se achica hasta entrar en el ÁREA SEGURA: el círculo inscripto,
 *      con margen. Se pierde tamaño y se gana que no se corte nada.
 *   2. Se apoya sobre un fondo elegido según el propio logo. Un logo negro
 *      sobre transparente necesita fondo claro; uno blanco necesita fondo
 *      oscuro, y sobre blanco desaparece entero.
 *
 * Apple no recorta en círculo: usa un logo rectangular en la cabecera y un
 * icono cuadrado. Por eso las medidas se derivan del mismo original pero con
 * tratamientos distintos.
 */

import sharp from "sharp";
import { sql } from "./db";
import { publicEnv } from "./env";

/** El original que se guarda. Cuadrado no: se respeta la forma que subieron. */
export const LADO_MASTER = 1024;

export const MAX_SUBIDA_LOGO = 5 * 1024 * 1024;
export const TIPOS_LOGO = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];

/**
 * Google pide 660x660 como mínimo. Vamos a 1024 porque el mismo archivo se usa
 * en pantallas grandes y porque no cuesta nada.
 */
export const LADO_GOOGLE = 1024;

/**
 * Cuánto del cuadrado puede ocupar el logo sin que el círculo lo coma.
 *
 * El círculo inscripto en un cuadrado toca los bordes en el medio de cada lado,
 * así que un logo cuadrado a lo ancho pierde las cuatro esquinas. Para que un
 * rectángulo entre entero hay que meterlo adentro del círculo, y el rectángulo
 * más grande que entra en un círculo de radio r tiene lado r·√2, o sea el 70,7%
 * del cuadrado. Google recomienda un área segura de 840 sobre 1024, que es el
 * 82%: más generoso porque asume que las esquinas del logo suelen estar vacías.
 *
 * Vamos al 76%, en el medio. Con 82% un logo con marco rectangular pierde las
 * puntas; con 70,7% todos los logos quedan chiquitos adentro de un círculo con
 * mucho aire.
 */
export const AREA_SEGURA = 0.76;

export type FondoLogo = "auto" | "claro" | "oscuro";

export const FONDO_CLARO = "#FFFFFF";
export const FONDO_OSCURO = "#141210";

/**
 * Normaliza lo que subió el comercio: orientación, tamaño y formato.
 *
 * Se guarda como PNG y NO como JPEG, al revés que la foto. El motivo es la
 * transparencia: la enorme mayoría de los logos vienen en PNG con fondo
 * transparente, y aplanarlos contra un color acá sería decidir el fondo una vez
 * y para siempre. Guardando el alfa, el fondo se elige después y se puede
 * cambiar sin volver a subir nada.
 */
export async function procesarLogo(entrada: Buffer): Promise<Buffer> {
  return sharp(entrada)
    .rotate()
    .resize(LADO_MASTER, LADO_MASTER, {
      fit: "inside",
      withoutEnlargement: true,
    })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/**
 * ¿El logo es claro u oscuro?
 *
 * Se mide sólo sobre los píxeles opacos. Promediar la imagen entera daría el
 * color del vacío —transparente, que sharp lee como negro— y un logo blanco
 * sobre transparente saldría "oscuro", que es justo al revés.
 */
export async function logoEsClaro(master: Buffer): Promise<boolean> {
  const { data, info } = await sharp(master)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  let suma = 0;
  let peso = 0;

  for (let i = 0; i < data.length; i += info.channels) {
    const a = data[i + 3] / 255;
    if (a < 0.15) continue; // casi transparente: no es parte del dibujo
    // Luminancia rápida, sin gamma: acá sólo hace falta saber de qué lado está.
    const l = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
    suma += l * a;
    peso += a;
  }

  if (peso === 0) return false; // logo totalmente transparente: tratarlo como oscuro
  return suma / peso > 0.6;
}

/** El fondo que va debajo del logo en el círculo de Google. */
export async function fondoDeLogo(master: Buffer, preferencia: FondoLogo): Promise<string> {
  if (preferencia === "claro") return FONDO_CLARO;
  if (preferencia === "oscuro") return FONDO_OSCURO;
  return (await logoEsClaro(master)) ? FONDO_OSCURO : FONDO_CLARO;
}

/**
 * El logo listo para Google: cuadrado, centrado en el área segura y sobre su
 * fondo. Es exactamente lo que se ve adentro del círculo.
 */
export async function logoParaGoogle(master: Buffer, preferencia: FondoLogo): Promise<Buffer> {
  const fondo = await fondoDeLogo(master, preferencia);
  const interior = Math.round(LADO_GOOGLE * AREA_SEGURA);

  const encogido = await sharp(master)
    .resize(interior, interior, {
      fit: "inside",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();

  const meta = await sharp(encogido).metadata();
  const ancho = meta.width ?? interior;
  const alto = meta.height ?? interior;

  return sharp({
    create: {
      width: LADO_GOOGLE,
      height: LADO_GOOGLE,
      channels: 4,
      background: fondo,
    },
  })
    .composite([
      {
        input: encogido,
        top: Math.round((LADO_GOOGLE - alto) / 2),
        left: Math.round((LADO_GOOGLE - ancho) / 2),
      },
    ])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/**
 * El logo rectangular de la cabecera de Apple, con el alfa intacto.
 *
 * Apple lo apoya sobre el color de la tarjeta, así que aplanarlo contra blanco
 * dejaría un rectángulo blanco flotando arriba de un pase bordó.
 */
export async function logoParaApple(master: Buffer, escala: 1 | 2 | 3): Promise<Buffer> {
  return sharp(master)
    .resize(160 * escala, 50 * escala, {
      fit: "inside",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/* -------------------------------------------------------------------------- */
/*  Base                                                                       */
/* -------------------------------------------------------------------------- */

export async function guardarLogo(businessId: string, png: Buffer): Promise<number> {
  const filas = (await sql()`
    update businesses
       set logo_blob = ${png},
           logo_mime = 'image/png',
           logo_version = logo_version + 1
     where id = ${businessId}
     returning logo_version
  `) as Array<{ logo_version: number }>;
  return filas[0]?.logo_version ?? 0;
}

export async function borrarLogo(businessId: string): Promise<void> {
  await sql()`
    update businesses
       set logo_blob = null, logo_mime = null,
           logo_fondo = 'auto', logo_version = logo_version + 1
     where id = ${businessId}
  `;
}

export async function cambiarFondoLogo(businessId: string, fondo: FondoLogo): Promise<void> {
  await sql()`
    update businesses
       set logo_fondo = ${fondo}, logo_version = logo_version + 1
     where id = ${businessId}
  `;
}

export interface LogoGuardado {
  blob: Buffer;
  fondo: FondoLogo;
}

export async function leerLogo(slug: string): Promise<LogoGuardado | null> {
  const filas = (await sql()`
    select logo_blob, logo_fondo from businesses
     where slug = ${slug} and logo_blob is not null
     limit 1
  `) as Array<{ logo_blob: Buffer | Uint8Array; logo_fondo: FondoLogo }>;

  const f = filas[0];
  if (!f) return null;
  return { blob: Buffer.from(f.logo_blob), fondo: f.logo_fondo ?? "auto" };
}

export const MEDIDAS_LOGO = ["google", "apple1x", "apple2x", "apple3x", "master"] as const;
export type MedidaLogo = (typeof MEDIDAS_LOGO)[number];

export function esMedidaLogo(x: string): x is MedidaLogo {
  return (MEDIDAS_LOGO as readonly string[]).includes(x);
}

export async function derivarLogo(
  master: Buffer,
  fondo: FondoLogo,
  medida: MedidaLogo
): Promise<Buffer> {
  switch (medida) {
    case "google":
      return logoParaGoogle(master, fondo);
    case "apple1x":
      return logoParaApple(master, 1);
    case "apple2x":
      return logoParaApple(master, 2);
    case "apple3x":
      return logoParaApple(master, 3);
    default:
      return master;
  }
}

/**
 * La dirección pública del logo.
 *
 * Se mira el mime y no la versión, por el mismo motivo que en la foto: la
 * versión sigue subiendo cuando el comercio borra el logo, así que usarla para
 * decidir si hay logo devolvía direcciones muertas.
 */
export function urlLogo(
  business: {
    slug: string;
    logo_version?: number | null;
    logo_mime?: string | null;
    logo_url?: string | null;
  },
  medida: MedidaLogo = "google"
): string | null {
  if (business.logo_mime) {
    const v = business.logo_version ?? 0;
    return `${publicEnv.siteUrl}/api/logo/${business.slug}/${v}-${medida}.png`;
  }
  return business.logo_url || null;
}
