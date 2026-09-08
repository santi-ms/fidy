/**
 * Crear el acceso al panel, la primera vez.
 *
 *   POST /api/panel/crear-acceso   { token, mail, clave }
 *
 * Autoriza con el token del link, y sólo mientras el comercio no tenga
 * contraseña. Una vez que la tiene, este endpoint deja de servir: si no, el
 * link viejo seguiría alcanzando para pisarle la contraseña a alguien.
 */

import { z } from "zod";
import { cookies } from "next/headers";
import { sql } from "@/lib/db";
import type { Business } from "@/lib/db";
import {
  hashearClave,
  loQueAndaMal,
  mailValido,
  normalizarMail,
  abrirSesion,
  COOKIE,
  opcionesDeCookie,
} from "@/lib/panel-auth";

export const runtime = "nodejs";

const Body = z.object({
  token: z.string().trim().min(8).max(120),
  mail: z.string().trim().min(5).max(254),
  clave: z.string().min(1).max(200),
});

export async function POST(req: Request) {
  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await req.json());
  } catch {
    return Response.json({ ok: false, error: "Revisá los datos." }, { status: 400 });
  }

  const filas = (await sql()`
    select * from businesses where panel_token = ${input.token} limit 1
  `) as Business[];
  const comercio = filas[0];
  if (!comercio) {
    return Response.json({ ok: false, error: "Ese link no es válido." }, { status: 404 });
  }
  if (comercio.password_hash) {
    return Response.json(
      { ok: false, error: "Este local ya tiene acceso creado. Entrá con tu mail y contraseña." },
      { status: 409 },
    );
  }

  const mail = normalizarMail(input.mail);
  if (!mailValido(mail)) {
    return Response.json({ ok: false, error: "Ese mail no parece válido." }, { status: 400 });
  }

  const mal = loQueAndaMal(input.clave);
  if (mal) return Response.json({ ok: false, error: mal }, { status: 400 });

  // Un mail, un local. Si no, dos comercios con el mismo mail y la
  // recuperación no sabría a cuál mandarle el link.
  const ocupado = (await sql()`
    select 1 from businesses
     where lower(email) = ${mail} and id <> ${comercio.id}
     limit 1
  `) as unknown[];
  if (ocupado.length > 0) {
    return Response.json(
      { ok: false, error: "Ese mail ya está usado por otro local. Escribinos y lo resolvemos." },
      { status: 409 },
    );
  }

  const hash = await hashearClave(input.clave);
  await sql()`
    update businesses
       set email = ${mail},
           password_hash = ${hash},
           password_set_at = now(),
           login_fallidos = 0,
           login_bloqueado_hasta = null
     where id = ${comercio.id}
  `;

  // Queda adentro: pedirle la contraseña a quien la acaba de elegir sería
  // hacerle repetir algo que escribió hace dos segundos.
  const sesion = await abrirSesion(comercio.id, req.headers.get("user-agent"));
  const jar = await cookies();
  jar.set(COOKIE, sesion, opcionesDeCookie());

  return Response.json({ ok: true, volver: `/panel/${input.token}` });
}
