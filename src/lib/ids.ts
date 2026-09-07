/**
 * Identificadores: seriales de tarjeta, tokens y normalización de teléfonos.
 */

import { customAlphabet } from "nanoid";

/**
 * Alfabeto sin caracteres ambiguos (0/O, 1/I/l). El serial termina impreso en
 * un código de barras que a veces el empleado tiene que tipear a mano cuando la
 * cámara no engancha; cada carácter confuso es un reclamo al soporte.
 */
const SAFE = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

const nanoSerial = customAlphabet(SAFE, 10);
const nanoToken = customAlphabet(
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
  32
);

/** Serial público de una tarjeta. Es lo que viaja en el QR. */
export function newSerial(): string {
  return nanoSerial();
}

/** Token secreto del pase para el web service de Apple. */
export function newAuthToken(): string {
  return nanoToken();
}

/* -------------------------------------------------------------------------- */
/*  Teléfonos argentinos                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Normaliza un teléfono argentino a formato E.164 (+549XXXXXXXXXX).
 *
 * La gente escribe su número de todas las formas imaginables:
 *   11 2345-6789 · (011) 15 2345 6789 · 0111523456789 · +54 9 11 2345 6789
 * Todas tienen que terminar en el mismo string, porque el teléfono es la clave
 * con la que reconocemos a un cliente que vuelve.
 *
 * Devuelve null si no parece un número argentino válido.
 */
export function normalizePhoneAr(input: string): string | null {
  if (!input) return null;

  let d = input.replace(/[^\d+]/g, "");
  d = d.replace(/^\+/, "");

  // Prefijo internacional 0054 → 54
  if (d.startsWith("0054")) d = d.slice(2);

  // Sin código de país: sacamos el 0 de larga distancia y el 15 de celular.
  if (!d.startsWith("54")) {
    if (d.startsWith("0")) d = d.slice(1);
    // 11 15 2345 6789 → el 15 va después del código de área (2 a 4 dígitos)
    d = d.replace(/^(\d{2,4})15(\d{6,8})$/, "$1$2");
    d = "54" + d;
  } else {
    // Ya trae 54. Puede venir con 9, con 15, o con ninguno.
    let rest = d.slice(2);
    if (rest.startsWith("9")) rest = rest.slice(1);
    if (rest.startsWith("0")) rest = rest.slice(1);
    rest = rest.replace(/^(\d{2,4})15(\d{6,8})$/, "$1$2");
    d = "54" + rest;
  }

  const national = d.slice(2); // sin el 54
  // Un número argentino nacional tiene 10 dígitos: área (2-4) + abonado.
  if (national.length !== 10) return null;
  if (!/^\d{10}$/.test(national)) return null;

  // El 9 marca celular, que es lo que necesita WhatsApp.
  return `+549${national}`;
}

/** Formato lindo para mostrar: +54 9 11 2345-6789 */
/**
 * Códigos de área argentinos de tres dígitos.
 *
 * En Argentina el área y el abonado siempre suman diez dígitos, pero el corte
 * se mueve: el 11 tiene dos dígitos y ocho de abonado, estos treinta y seis
 * tienen tres y siete, y todo el resto tiene cuatro y seis. Sin esta lista no
 * hay forma de saber dónde parte el número, y un teléfono de Eldorado se
 * mostraría como "37 5660-0000" en vez de "3756 60-0000".
 */
const AREAS_3 = new Set([
  "220", "221", "223", "230", "236", "237", "249", "260", "261", "263",
  "264", "266", "280", "291", "297", "299", "336", "341", "342", "343",
  "345", "348", "351", "353", "358", "362", "364", "370", "376", "379",
  "380", "381", "383", "385", "387", "388",
]);

/** Largo del código de área de un número nacional de diez dígitos. */
function areaLength(national: string): number {
  if (national.startsWith("11")) return 2;
  if (AREAS_3.has(national.slice(0, 3))) return 3;
  return 4;
}

/** Formato lindo para mostrar: +54 9 11 2345-6789, +54 9 3756 60-0000 */
export function formatPhoneAr(e164: string): string {
  const m = e164.match(/^\+549(\d{10})$/);
  if (!m) return e164;

  const national = m[1];
  const len = areaLength(national);
  const area = national.slice(0, len);
  const rest = national.slice(len);

  // Los últimos cuatro dígitos van siempre solos, sea cual sea el área: queda
  // 2345-6789 en el 11, 512-3456 en Córdoba y 60-0000 en Misiones.
  const tail = rest.slice(-4);
  const head = rest.slice(0, -4);

  return `+54 9 ${area} ${head}-${tail}`;
}

/** Link de WhatsApp con mensaje precargado. */
export function whatsappLink(phoneE164: string, message?: string): string {
  const number = phoneE164.replace(/\D/g, "");
  const base = `https://wa.me/${number}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

/** Slug para URLs a partir del nombre de un comercio. */
export function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}
