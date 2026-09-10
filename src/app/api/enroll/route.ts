/**
 * Alta de un cliente.
 *
 *   POST /api/enroll   { slug, name, phone, birthday?, consent }
 *
 * Es lo que ocurre cuando alguien escanea el QR del mostrador y completa el
 * formulario. Se ejecuta una sola vez por cliente y comercio.
 *
 * El consentimiento se guarda con fecha, IP y el texto exacto que la persona
 * aceptó. La Ley 25.326 exige consentimiento expreso e informado, y "el
 * cliente tildó algo" no sirve como prueba si no queda registrado qué decía.
 */

import { z } from "zod";
import {
  getBusinessBySlug,
  getActiveProgram,
  findCustomerByPhone,
  createCustomer,
  findCard,
  createCard,
  insertTransaction,
  loadCardContext,
  countActiveCards,
} from "@/lib/db";
import { newSerial, newAuthToken, normalizePhoneAr } from "@/lib/ids";
import { provisionGoogle } from "@/lib/sync-card";
import { topeDe } from "@/lib/plans";
import { hayMercadoPago } from "@/lib/mercadopago";

export const runtime = "nodejs";

const CONSENT_TEXT =
  "Acepto recibir comunicaciones del comercio y que mis datos se usen para el " +
  "programa de fidelidad. Puedo pedir la baja cuando quiera.";

const Body = z.object({
  slug: z.string().min(1).max(64),
  programId: z.string().uuid().optional(),
  name: z.string().min(2).max(80),
  phone: z.string().min(6).max(30),
  birthday: z.string().optional(),
  consent: z.literal(true, { message: "Hay que aceptar los términos." }),
});

export async function POST(req: Request) {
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

  /* --- Comercio y programa ----------------------------------------------- */

  const business = await getBusinessBySlug(input.slug);
  if (!business) {
    return Response.json({ ok: false, error: "Comercio no encontrado." }, { status: 404 });
  }

  const program = await getActiveProgram(business.id, input.programId);
  if (!program) {
    return Response.json(
      { ok: false, error: "Este comercio todavía no tiene un programa activo." },
      { status: 409 }
    );
  }

  /* --- Cupo del plan ------------------------------------------------------ */

  // El tope se verifica ANTES de crear al cliente, pero sólo frena a los que
  // todavía no tienen tarjeta en este comercio: alguien que ya se había
  // anotado y vuelve a escanear el QR entra siempre, porque ya está contado y
  // porque dejar afuera a un cliente existente rompe el programa del comercio
  // en vez de empujarlo a pagar.
  const tope = topeDe(business.plan);
  if (tope !== null) {
    const yaEstaba = await findCustomerByPhone(business.id, phone);
    if (!yaEstaba && (await countActiveCards(business.id)) >= tope) {
      /*
       * El texto no promete una solución que dependa de un tercero.
       *
       * Antes decía "avisale en la caja: con un toque lo amplía", y eso era
       * falso cuando el cobro está apagado: el comercio no tiene ningún botón
       * que apretar, así que el empleado quedaba prometiendo algo que no podía
       * cumplir, delante del cliente. Y tampoco le cuenta al cliente del plan
       * de nadie: eso deja mal parado al comercio con su propio cliente.
       *
       * Igual esto casi no se ve: la pantalla de alta ya avisa antes de dibujar
       * el formulario. Queda para el caso en que el local se llene entre que la
       * persona abrió la página y apretó enviar.
       */
      return Response.json(
        {
          ok: false,
          error: hayMercadoPago()
            ? `${business.name} está terminando de acomodar su programa. Avisale a quien te ` +
              "atiende y lo resuelven en el momento."
            : `${business.name} está terminando de acomodar su programa. Mostrale esta ` +
              "pantalla a quien te atiende.",
          reason: "cupo_lleno",
        },
        { status: 409 }
      );
    }
  }

  /* --- Cliente (si ya estaba, se reusa) ----------------------------------- */

  let customerId: string;
  try {
    const existing = await findCustomerByPhone(business.id, phone);
    if (existing) {
      customerId = existing.id;
    } else {
      const ip =
        req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
        req.headers.get("x-real-ip") ||
        null;

      customerId = await createCustomer({
        businessId: business.id,
        name: input.name.trim(),
        phone,
        birthday: input.birthday,
        consentIp: ip,
        consentText: CONSENT_TEXT,
        source: "qr",
      });
    }
  } catch (err) {
    console.error("[enroll] no se pudo crear el cliente:", err);
    return Response.json(
      { ok: false, error: "No se pudo completar el alta. Probá de nuevo." },
      { status: 500 }
    );
  }

  /* --- Tarjeta (si ya tenía una, se devuelve esa) ------------------------- */

  let serial: string;
  try {
    const existing = await findCard(program.id, customerId);
    if (existing) {
      serial = existing.serial;
    } else {
      serial = newSerial();
      const cardId = await createCard({
        programId: program.id,
        customerId,
        serial,
        authToken: newAuthToken(),
        initialBalance: program.type === "giftcard" ? (program.initial_balance ?? 0) : 0,
      });

      await insertTransaction({
        cardId,
        businessId: business.id,
        kind: "enroll",
      });
    }
  } catch (err) {
    console.error("[enroll] no se pudo crear la tarjeta:", err);
    return Response.json(
      { ok: false, error: "No se pudo crear la tarjeta." },
      { status: 500 }
    );
  }

  /* --- Google Wallet ------------------------------------------------------ */

  let googleSaveUrl: string | null = null;
  const ctx = await loadCardContext(serial);
  if (ctx) {
    try {
      googleSaveUrl = await provisionGoogle(ctx);
    } catch (err) {
      // Que falle Google no puede impedir el alta: el cliente está parado en
      // el mostrador. La tarjeta existe y se puede reintentar después.
      console.error("[enroll] Google Wallet:", err);
    }
  }

  return Response.json({
    ok: true,
    serial,
    cardUrl: `/t/${serial}`,
    googleSaveUrl,
    appleUrl: `/api/wallet/pass/${serial}`,
  });
}
