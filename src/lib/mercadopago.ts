/**
 * Mercado Pago: suscripciones y validación de webhooks.
 *
 * Se usa la API de "preapproval" sin plan asociado. Con plan asociado el
 * precio vive del lado de Mercado Pago y hay que mantenerlo sincronizado a
 * mano cada vez que ajustamos por IPC; sin plan, el precio viaja en cada alta
 * y la única fuente de verdad sigue siendo `src/lib/plans.ts`. Con dos planes
 * y ajustes semestrales, la segunda opción es menos cosas que se pueden
 * desincronizar.
 *
 * Todo se hace con `fetch` y no con el SDK oficial. El SDK arrastra
 * dependencias y una capa de tipos que envejece peor que la API misma; acá se
 * usan tres endpoints y la validación de firma, que son treinta líneas.
 *
 * Documentación verificada el 6 de septiembre de 2026:
 *   https://www.mercadopago.com.ar/developers/es/reference/online-payments/subscriptions/create-preapproval/post
 *   https://www.mercadopago.com.ar/developers/es/docs/your-integrations/notifications/webhooks
 */

import { createHmac, timingSafeEqual } from "node:crypto";

const API = "https://api.mercadopago.com";

function token(): string {
  const t = process.env.MP_ACCESS_TOKEN;
  if (!t) throw new Error("Falta MP_ACCESS_TOKEN.");
  return t;
}

/**
 * ¿Está configurado el cobro? Mientras no lo esté, las pantallas dan 404.
 *
 * Pide LAS DOS claves. Con el token solo, la pantalla de pago aparece, el
 * dueño paga, y la notificación que lo activa se rechaza por falta de secreto:
 * un comercio que pagó y sigue con el tope de diez, enterándose por el resumen
 * de la tarjeta. Es peor que no cobrar. Prendido a medias es apagado.
 */
export function hayMercadoPago(): boolean {
  return Boolean(process.env.MP_ACCESS_TOKEN) && Boolean(process.env.MP_WEBHOOK_SECRET);
}

/* -------------------------------------------------------------------------- */
/*  Suscripciones                                                              */
/* -------------------------------------------------------------------------- */

/** Los estados que informa Mercado Pago, copiados tal cual. */
export type EstadoMP = "pending" | "authorized" | "paused" | "cancelled";

export interface Suscripcion {
  id: string;
  status: EstadoMP;
  init_point: string;
  external_reference: string | null;
  next_payment_date: string | null;
  payer_email?: string;
}

interface CrearInput {
  /** Id del comercio. Viaja como external_reference para atar el webhook. */
  businessId: string;
  /** Nombre del comercio, para que el dueño reconozca el cargo en su resumen. */
  nombreComercio: string;
  /** El correo con el que va a pagar. Mercado Pago lo exige. */
  email: string;
  /** Cuánto se cobra por período, en pesos. */
  monto: number;
  /** Cada cuántos meses. 1 el mensual, 12 el anual. */
  cadaMeses: number;
  /** A dónde vuelve el dueño después de autorizar. */
  backUrl: string;
}

async function pedir<T>(ruta: string, init: RequestInit): Promise<T> {
  const res = await fetch(`${API}${ruta}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token()}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    // Mercado Pago corta a los 22 segundos del lado del webhook; del lado del
    // que llama, esperar más que eso es tener al dueño mirando una pantalla en
    // blanco. Mejor fallar y que reintente.
    signal: AbortSignal.timeout(20_000),
  });

  const cuerpo = await res.text();
  if (!res.ok) {
    // El mensaje de Mercado Pago va a los registros, no a la pantalla: puede
    // traer el correo del pagador y detalles de la cuenta.
    console.error(`[mp] ${init.method} ${ruta} → ${res.status}`, cuerpo.slice(0, 500));
    throw new Error(`Mercado Pago devolvió ${res.status}`);
  }
  return JSON.parse(cuerpo) as T;
}

/**
 * El texto de la suscripción, sin acentos ni símbolos.
 *
 * Mercado Pago contesta "Parameters passed are invalid" —sin decir cuál— a
 * cualquier `reason` con un carácter fuera de ASCII. Lo probé el 11/9/2026
 * con el token de producción: "Fidy · Prueba" y "Fidy - Café Martínez" se
 * rechazan, "Fidy - Cafe Martinez" se crea. Como el nombre del local lo
 * escribe el dueño y en Argentina casi todos llevan tilde, sin esto no se
 * podía cobrar a casi nadie y el error no decía por qué.
 */
function soloAscii(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^ -~]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}

/**
 * Crea la suscripción y devuelve el link donde el dueño la autoriza.
 *
 * Nace en `pending`: recién pasa a `authorized` cuando la persona entra al
 * init_point, elige tarjeta y confirma. Por eso el estado NO se toma de acá
 * sino del webhook, que es el único que sabe si llegó hasta el final.
 */
export async function crearSuscripcion(input: CrearInput): Promise<Suscripcion> {
  return pedir<Suscripcion>("/preapproval", {
    method: "POST",
    body: JSON.stringify({
      // Lo que el dueño va a leer en el checkout y en el resumen de su tarjeta.
      // Va el nombre de su local y no el nuestro: seis meses después, "Fidy" en
      // un resumen es un cargo que nadie reconoce y termina en contracargo.
      reason: soloAscii(`Fidy - ${input.nombreComercio}`),
      external_reference: input.businessId,
      payer_email: input.email,
      back_url: input.backUrl,
      auto_recurring: {
        frequency: input.cadaMeses,
        frequency_type: "months",
        transaction_amount: input.monto,
        currency_id: "ARS",
      },
    }),
  });
}

export async function obtenerSuscripcion(id: string): Promise<Suscripcion> {
  return pedir<Suscripcion>(`/preapproval/${encodeURIComponent(id)}`, { method: "GET" });
}

/**
 * El pago recurrente que Mercado Pago cobró (o intentó cobrar).
 * Llega por el webhook `subscription_authorized_payment`.
 */
export interface PagoAutorizado {
  id: string;
  preapproval_id: string;
  status: string;
  transaction_amount: number;
  payment_id?: number;
}

export async function obtenerPagoAutorizado(id: string): Promise<PagoAutorizado> {
  return pedir<PagoAutorizado>(`/authorized_payments/${encodeURIComponent(id)}`, {
    method: "GET",
  });
}

/** Da de baja la suscripción. El comercio sigue andando; deja de cobrarse. */
export async function cancelarSuscripcion(id: string): Promise<void> {
  await pedir(`/preapproval/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify({ status: "cancelled" }),
  });
}

/* -------------------------------------------------------------------------- */
/*  Firma de los webhooks                                                      */
/* -------------------------------------------------------------------------- */

/**
 * ¿La notificación viene de Mercado Pago?
 *
 * Sin esto, la dirección del webhook es un endpoint público donde cualquiera
 * puede mandar "este comercio pagó hasta 2030". Es la única defensa que hay.
 *
 * Mercado Pago manda `x-signature: ts=<epoch>,v1=<hex>`, y el hash es
 * HMAC-SHA256 en hexadecimal de esta plantilla exacta, con el secreto de
 * "Tus integraciones → Webhooks" como clave:
 *
 *     id:<data.id>;request-id:<x-request-id>;ts:<ts>;
 *
 * Dos detalles que no se pueden inventar y hacen fallar la validación en
 * silencio si se pasan por alto:
 *
 *   · El `data.id` sale del parámetro de la URL, no del cuerpo.
 *   · Si es alfanumérico va en minúsculas.
 *
 * Si no hay secreto configurado se rechaza todo. Un webhook sin firma
 * verificada es peor que no tener webhook: da por buenos cobros inventados.
 */
export function firmaValida(req: Request, url: URL): boolean {
  const secreto = process.env.MP_WEBHOOK_SECRET;
  if (!secreto) {
    console.error("[mp] falta MP_WEBHOOK_SECRET: se rechaza la notificación");
    return false;
  }

  const firma = req.headers.get("x-signature");
  const requestId = req.headers.get("x-request-id") ?? "";
  if (!firma) return false;

  let ts = "";
  let v1 = "";
  for (const parte of firma.split(",")) {
    const [k, v] = parte.split("=", 2);
    if (!k || v === undefined) continue;
    if (k.trim() === "ts") ts = v.trim();
    if (k.trim() === "v1") v1 = v.trim();
  }
  if (!ts || !v1) return false;

  // Una firma vieja es una repetición: alguien guardó una notificación buena y
  // la vuelve a mandar. Cinco minutos alcanzan de sobra para los reintentos
  // legítimos, que Mercado Pago hace cada quince minutos con firma nueva.
  const edad = Math.abs(Date.now() / 1000 - Number(ts));
  if (!Number.isFinite(edad) || edad > 300) {
    console.warn("[mp] notificación con marca de tiempo vieja:", ts);
    return false;
  }

  const dataId = (url.searchParams.get("data.id") ?? "").toLowerCase();
  const manifiesto = `id:${dataId};request-id:${requestId};ts:${ts};`;
  const esperado = createHmac("sha256", secreto).update(manifiesto).digest("hex");

  // Comparación de tiempo constante: comparar dos hexadecimales con === filtra
  // información por el tiempo que tarda en cortar.
  const a = Buffer.from(esperado, "utf8");
  const b = Buffer.from(v1, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}
