/**
 * Pedir un link para elegir una contraseña nueva.
 *
 *   POST /api/panel/olvide   { mail }
 *
 * Contesta que sí siempre, exista ese mail o no. Es la misma razón que en
 * `entrar`: si dijéramos "ese mail no está registrado", probando direcciones se
 * podría averiguar qué comercios usan Fidy.
 *
 * Tampoco falla cuando no hay servicio de mails configurado. En ese caso el
 * link no sale, la pantalla ya avisó que se resuelve por WhatsApp, y el
 * comercio no queda esperando algo que no va a llegar.
 */

import { z } from "zod";
import { sql } from "@/lib/db";
import type { Business } from "@/lib/db";
import { normalizarMail, crearReset } from "@/lib/panel-auth";
import { hayMail, mandarMail } from "@/lib/mail";
import { publicEnv } from "@/lib/env";
import { brand } from "@/lib/brand";

export const runtime = "nodejs";

const Body = z.object({ mail: z.string().trim().min(1).max(254) });

export async function POST(req: Request) {
  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await req.json());
  } catch {
    return Response.json({ ok: false, error: "Revisá el mail." }, { status: 400 });
  }

  const mail = normalizarMail(input.mail);

  const filas = (await sql()`
    select * from businesses
     where lower(email) = ${mail} and password_hash is not null
     limit 1
  `) as Business[];
  const comercio = filas[0];

  if (comercio && hayMail()) {
    const token = await crearReset(comercio.id);
    const link = `${publicEnv.siteUrl}/panel/nueva-clave/${token}`;

    await mandarMail({
      para: comercio.email!,
      asunto: `Elegí una contraseña nueva · ${brand.name}`,
      texto:
        `Hola! Alguien pidió cambiar la contraseña del panel de ${comercio.name}.\n\n` +
        `Si fuiste vos, entrá acá y elegí una nueva:\n\n${link}\n\n` +
        `El link vale por dos horas y se usa una sola vez.\n\n` +
        `Si no fuiste vos, no hagas nada: tu contraseña sigue siendo la de siempre ` +
        `y nadie entró a tu panel.`,
    });
  }

  return Response.json({ ok: true });
}
