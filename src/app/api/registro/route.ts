/**
 * Alta autoservicio de un comercio.
 *
 *   POST /api/registro   { nombre, telefono, ciudad, tipo, ... }
 *
 * Es el mismo `createBusiness` que usa el panel de agencia, pero sin token de
 * administración: lo llama cualquiera que llene el formulario de /registro.
 *
 * Todo el archivo existe por una sola razón. Cada alta crea una clase en
 * Google Wallet, y una clase en Google Wallet NO SE PUEDE BORRAR NUNCA: no hay
 * DELETE en la API, no tiene campo de estado como los objetos, y una vez
 * publicada tampoco vuelve a borrador. Como emisor agregador, cada clase es
 * además una declaración formal de que ese comercio nos autorizó a emitir en su
 * nombre. Un script que mande cincuenta altas de madrugada deja cincuenta
 * declaraciones falsas y permanentes en una cuenta que Google revisa a mano.
 *
 * De ahí los cuatro filtros, en orden de costo creciente:
 *
 *   1. El interruptor. Mientras `NEXT_PUBLIC_AUTOSERVICIO` no esté prendida,
 *      esto devuelve 404 y no existe. Es el que está puesto hoy.
 *   2. Un teléfono, un comercio. Es el mismo dato con el que después se
 *      reconoce al dueño, así que no puede repetirse igual.
 *   3. Tope por IP: tres altas por día. Un centro comercial con varios locales
 *      sale de la misma IP y tiene que poder, un bot no.
 *   4. Tope global: veinte altas por día en toda la plataforma. Es la red por
 *      si las otras tres fallan. Con el volumen de hoy nadie lo va a rozar, y
 *      el día que lo roce quiero enterarme yo antes que Google.
 *
 * Ninguno de los cuatro pide verificar el teléfono de verdad, porque no hay
 * proveedor de SMS. El freno real sigue siendo que Santi mira el panel, y por
 * eso cada alta le manda un mail: sin eso "mirar el panel" es acordarse de
 * entrar, y un alta falsa un sábado a la noche se descubre el lunes.
 */

import { z } from "zod";
import { createBusiness } from "@/lib/admin";
import { sql } from "@/lib/db";
import { normalizePhoneAr, formatPhoneAr } from "@/lib/ids";
import { autoservicioActivo, publicEnv } from "@/lib/env";
import { brand } from "@/lib/brand";
import { mandarMail } from "@/lib/mail";

export const runtime = "nodejs";

const TOPE_POR_IP = 3;
const TOPE_GLOBAL = 20;

const Body = z.object({
  name: z.string().trim().min(2, "Poné el nombre del local.").max(80),
  phone: z.string().trim().min(1, "Escribí tu WhatsApp.").max(30),
  city: z.string().trim().max(80).optional(),
  brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),

  programType: z.enum([
    "stamps",
    "points",
    "discount",
    "cashback",
    "membership",
    "giftcard",
  ]),
  programName: z.string().trim().max(80).optional(),
  rewardText: z.string().trim().max(80).optional(),
  stampsRequired: z.number().int().min(2).max(40).optional(),
  stampIcon: z.enum(["circle", "coffee", "star", "heart", "check", "paw"]).optional(),
  pointsPerUnit: z.number().positive().max(1000).optional(),
  nivelInicial: z.number().min(0).max(100).optional(),
  nivelAlto: z.number().min(0).max(100).optional(),
  umbralAlto: z.number().nonnegative().optional(),
  monthlyQuota: z.number().int().min(1).max(500).optional(),
  initialBalance: z.number().nonnegative().optional(),
});

/**
 * La IP del visitante. En Vercel llega en `x-forwarded-for`, que puede traer
 * varias separadas por coma: la primera es la del cliente y el resto son los
 * proxies del camino. Se toma la primera y se recorta, porque una cabecera
 * inventada de dos kilobytes no tiene por qué entrar en la base.
 */
function ipDe(req: Request): string | undefined {
  const raw =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim();
  return raw ? raw.slice(0, 45) : undefined;
}

/** El nombre del programa, si el dueño no escribió ninguno. */
function nombrePorDefecto(tipo: string, sellos?: number): string {
  switch (tipo) {
    case "stamps":
      return `Juntá ${sellos ?? 10} sellos`;
    case "points":
      return "Sumá puntos";
    case "discount":
      return "Descuento por nivel";
    case "cashback":
      return "Te devolvemos parte";
    case "membership":
      return "Abono mensual";
    default:
      return "Gift card";
  }
}

export async function POST(req: Request) {
  if (!autoservicioActivo()) {
    return Response.json({ ok: false, error: "No disponible." }, { status: 404 });
  }

  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await req.json());
  } catch (err) {
    const issue =
      err instanceof z.ZodError ? err.issues[0]?.message : "Revisá los datos.";
    return Response.json({ ok: false, error: issue }, { status: 400 });
  }

  const phone = normalizePhoneAr(input.phone);
  if (!phone) {
    return Response.json(
      { ok: false, error: "Ese número no parece válido. Ej: 11 2345-6789" },
      { status: 400 }
    );
  }

  const ip = ipDe(req);

  /* --- Los topes ---------------------------------------------------------- */

  // Las tres cuentas van en una sola consulta: son tres viajes a Neon si se
  // hacen sueltas, y esto corre antes de cada alta.
  const [conteo] = (await sql()`
    select
      (select count(*) from businesses where phone = ${phone})::int as por_telefono,
      (select count(*) from businesses
        where signup_ip = ${ip ?? null} and signup_ip is not null
          and created_at >= now() - interval '24 hours')::int as por_ip,
      (select count(*) from businesses
        where self_signup and created_at >= now() - interval '24 hours')::int as global
  `) as Array<{ por_telefono: number; por_ip: number; global: number }>;

  if (conteo.por_telefono > 0) {
    return Response.json(
      {
        ok: false,
        error:
          "Ese número ya tiene un local cargado. Escribinos por WhatsApp y lo vemos.",
        reason: "telefono_repetido",
      },
      { status: 409 }
    );
  }

  if (conteo.por_ip >= TOPE_POR_IP) {
    return Response.json(
      {
        ok: false,
        error:
          "Ya cargaste varios locales desde esta conexión hoy. Si tenés más, escribinos por WhatsApp.",
        reason: "tope_ip",
      },
      { status: 429 }
    );
  }

  if (conteo.global >= TOPE_GLOBAL) {
    console.warn("[registro] tope global del día alcanzado");
    return Response.json(
      {
        ok: false,
        error: "Estamos con muchas altas juntas. Escribinos por WhatsApp y te lo dejamos andando hoy.",
        reason: "tope_global",
      },
      { status: 429 }
    );
  }

  /* --- Alta --------------------------------------------------------------- */

  // Los niveles de descuento y cashback llegan como tres números sueltos y no
  // como el arreglo de escalones: el formulario público pide lo mínimo que se
  // puede pedir sin que el comercio quede a medio configurar. El escalón bajo
  // arranca en cero a propósito —es el beneficio de bienvenida— y el alto en
  // el monto que puso el dueño.
  const tiers =
    input.programType === "discount" || input.programType === "cashback"
      ? [
          { name: "Inicial", threshold: 0, value: input.nivelInicial ?? 5 },
          {
            name: "Frecuente",
            threshold: input.umbralAlto ?? 60000,
            value: input.nivelAlto ?? 10,
          },
        ]
      : undefined;

  try {
    const r = await createBusiness({
      name: input.name,
      phone,
      city: input.city,
      brandColor: input.brandColor,
      programType: input.programType,
      programName: input.programName || nombrePorDefecto(input.programType, input.stampsRequired),
      stampsRequired:
        input.programType === "stamps" ? (input.stampsRequired ?? 10) : undefined,
      rewardText: input.rewardText,
      stampIcon: input.stampIcon,
      pointsPerUnit: input.pointsPerUnit,
      tiers,
      monthlyQuota: input.monthlyQuota,
      initialBalance: input.initialBalance,
      selfSignup: true,
      signupIp: ip,
    });

    // El plan arranca en gratis: diez clientes, sin tarjeta de crédito. Es la
    // promesa de la portada y también el techo del daño si el que se anotó no
    // era un comercio de verdad.
    await sql()`
      update businesses set plan = 'free', plan_started_at = now()
       where id = ${r.businessId}
    `;

    // El aviso a Fidy. No se espera: si Resend tarda, el dueño no tiene por
    // qué mirar una pantalla en blanco por un mail que no es para él. Y si
    // falla, queda en los logs y el alta sale igual.
    if (brand.email) {
      void mandarMail({
        para: brand.email,
        asunto: `Se anotó solo: ${input.name.trim()}`,
        texto:
          `${input.name.trim()} acaba de crear su local en ${publicEnv.siteUrl}/registro.\n\n` +
          `WhatsApp: ${formatPhoneAr(phone)}\n` +
          `Ciudad: ${input.city?.trim() || "no puso"}\n` +
          `Programa: ${input.programType}${input.rewardText ? ` · premio: ${input.rewardText.trim()}` : ""}\n` +
          (r.googleError ? `\nOJO: la clase de Google no se pudo crear (${r.googleError}). Reintentala desde el panel.\n` : "") +
          `\nEn el panel de agencia figura con la marca "se anotó solo": ${publicEnv.siteUrl}/admin\n` +
          `Su alta de clientes: ${publicEnv.siteUrl}/alta/${r.slug}\n`,
      }).then((salio) => {
        if (!salio) console.error("[registro] no salió el aviso del alta de", r.slug);
      });
    }

    return Response.json({
      ok: true,
      slug: r.slug,
      panelToken: r.panelToken,
      staffPin: r.staffPin,
      // Si Google falla, el comercio queda igual y andando: la clase se
      // reintenta desde el panel de agencia. No es motivo para perder el alta.
      googleError: r.googleError,
    });
  } catch (err) {
    console.error("[registro] alta fallida:", err);
    return Response.json(
      { ok: false, error: "No se pudo crear el local. Probá de nuevo en un minuto." },
      { status: 500 }
    );
  }
}
