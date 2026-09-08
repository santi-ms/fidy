/**
 * Destrabar el acceso de un comercio.
 *
 *   POST /api/admin/destrabar   { businessId }
 *   Authorization: Bearer {ADMIN_TOKEN}
 *
 * Existe por una razón concreta: mientras el envío de mails esté apagado, un
 * dueño que se olvide la contraseña no tiene forma de volver a entrar solo. Sin
 * esto habría que abrir la base a mano, que es justo lo que no queremos hacer
 * un sábado con un comercio esperando del otro lado del WhatsApp.
 *
 * Qué hace: le borra la contraseña. El link de siempre —el que ya tiene
 * guardado, el que aparece en la columna "Panel" de esta misma tabla— vuelve a
 * llevarlo a la pantalla donde elige una nueva, igual que la primera vez.
 *
 * El mail se deja como está: es su usuario, y borrarlo lo obligaría a volver a
 * escribirlo sin motivo. Las sesiones abiertas se cierran todas, porque si el
 * pedido vino de que alguien más entró, dejarlas vivas no arregla nada.
 */

import { z } from "zod";
import { adminTokenIsValid } from "@/lib/admin";
import { sql } from "@/lib/db";
import { limpiarFallosDeMail } from "@/lib/panel-auth";

export const runtime = "nodejs";

const Body = z.object({ businessId: z.string().uuid() });

export async function POST(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  if (!adminTokenIsValid(auth.replace(/^Bearer\s+/i, "").trim())) {
    return Response.json({ ok: false, error: "No autorizado." }, { status: 401 });
  }

  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await req.json());
  } catch {
    return Response.json({ ok: false, error: "Falta el comercio." }, { status: 400 });
  }

  const filas = (await sql()`
    update businesses
       set password_hash = null, password_set_at = null
     where id = ${input.businessId}
    returning slug, panel_token, email
  `) as Array<{ slug: string; panel_token: string; email: string | null }>;

  const comercio = filas[0];
  if (!comercio) {
    return Response.json({ ok: false, error: "Ese comercio no existe." }, { status: 404 });
  }

  await sql()`delete from panel_sessions where business_id = ${input.businessId}`;
  await sql()`delete from panel_resets where business_id = ${input.businessId}`;

  // Si el pedido vino de que se equivocó cinco veces, dejarlo frenado sería
  // destrabarlo y que igual no pueda entrar por quince minutos.
  if (comercio.email) await limpiarFallosDeMail(comercio.email);

  return Response.json({ ok: true, slug: comercio.slug, panel_token: comercio.panel_token });
}
