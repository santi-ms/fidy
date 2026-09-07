/**
 * Datos de la marca y del contacto comercial.
 *
 * Todo esto sale de variables de entorno para que cambiar el nombre, el
 * teléfono o el precio no requiera tocar código ni volver a construir nada
 * a mano. Google, además, exige que el sitio tenga datos de soporte visibles
 * y coherentes antes de dar acceso de publicación.
 */

import { publicEnv } from "./env";

function env(name: string, fallback = ""): string {
  return (process.env[name] ?? fallback).trim();
}

export const brand = {
  /** Nombre comercial del producto. */
  name: publicEnv.brandName,

  /** Correo de soporte. Google lo pide para el perfil de negocio. */
  email: env("NEXT_PUBLIC_SUPPORT_EMAIL"),

  /** Teléfono de soporte en formato internacional. También lo pide Google. */
  phone: env("NEXT_PUBLIC_SUPPORT_PHONE"),

  /** WhatsApp comercial. Si no está, se usa el teléfono de soporte. */
  get whatsapp(): string {
    return env("NEXT_PUBLIC_WHATSAPP", env("NEXT_PUBLIC_SUPPORT_PHONE"));
  },

  /** Precio mensual por local, en pesos. */
  priceArs: env("NEXT_PUBLIC_PRICE_ARS"),

  /** Precio mensual pagando el año por adelantado. */
  priceArsAnual: env("NEXT_PUBLIC_PRICE_ARS_ANUAL"),

  /** Razón social o nombre de quien factura. */
  legalName: env("NEXT_PUBLIC_LEGAL_NAME"),

  /** Ciudad y provincia, para el pie del sitio. */
  location: env("NEXT_PUBLIC_LOCATION", "Argentina"),

  site: publicEnv.siteUrl,
};

/** Link de WhatsApp con un mensaje ya escrito. */
/**
 * El link de WhatsApp sin mensaje, para que quien lo use le pegue el suyo
 * codificado. Existe porque varias pantallas arman mensajes distintos sobre el
 * mismo numero y no tiene sentido que cada una repita el replace.
 */
export function waBase(): string {
  const n = brand.whatsapp.replace(/\D/g, "");
  return n ? `https://wa.me/${n}?text=` : "#contacto";
}

export function waLink(message: string): string {
  const number = brand.whatsapp.replace(/\D/g, "");
  if (!number) return "#contacto";
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

/* -------------------------------------------------------------------------- */
/*  Precio                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * El precio nunca se esconde.
 *
 * Antes, si la variable de entorno faltaba, la portada renderizaba "el precio
 * depende del rubro" y el botón cambiaba a "pedir una propuesta". Era la
 * contradicción más cara de la página: todo el argumento es que la competencia
 * cobra en dólares y nosotros en pesos, y el único que escondía el número en
 * pesos éramos nosotros.
 *
 * Estos valores se pisan con NEXT_PUBLIC_PRICE_ARS y NEXT_PUBLIC_PRICE_ARS_ANUAL.
 * El mensual queda apenas debajo del de Gastuki y en línea con Fidufy; el anual
 * son diez meses, o sea dos de regalo.
 */
export const PRECIO_MENSUAL = 22900;
export const PRECIO_ANUAL = 18900;

function precio(valor: string, respaldo: number): number {
  const n = Number(valor);
  return Number.isFinite(n) && n > 0 ? n : respaldo;
}

export function priceMonthly(): number {
  return precio(brand.priceArs, PRECIO_MENSUAL);
}

export function priceYearly(): number {
  return precio(brand.priceArsAnual, PRECIO_ANUAL);
}

const PESOS = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

export function pesos(n: number): string {
  return "$" + PESOS.format(Math.round(n));
}

/** Precio mensual ya formateado. Siempre devuelve un número, nunca null. */
export function formattedPrice(): string {
  return pesos(priceMonthly());
}

/**
 * Cuántos cafés por mes son el abono, para traducirlo a unidades del negocio.
 * Un café de especialidad en Argentina ronda los 3.800 pesos a esta fecha.
 */
export function cafesPorMes(precioCafe = 3800): number {
  return Math.round(priceMonthly() / precioCafe);
}
