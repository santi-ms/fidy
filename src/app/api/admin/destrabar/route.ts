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
 * Qué hace: le borra la contraseña Y LE CAMBIA EL LINK. Sin contraseña, el link
 * vuelve a ser lo que era la primera vez: el primero que lo abre elige mail y
 * contraseña y se queda con el panel. Y el link viejo ya anduvo dando vueltas
 * —el dueño lo reenvió al grupo del local, quedó en un WhatsApp abierto arriba
 * del mostrador— así que dejarlo vivo sin contraseña es abrirle la puerta a
 * cualquiera que lo tenga. El link nuevo lo tienen dos personas: quien apretó
 * el botón y el dueño al que se lo manda.
 *
 * El mail se deja como está: es su usuario, y borrarlo lo obligaría a volver a
 * escribirlo sin motivo. Las sesiones abiertas se cierran todas, porque si el
 * pedido vino de que alguien más entró, dejarlas vivas no arregla nada.
 */

import { z } from "zod";
import { puedeAdministrar } from "@/lib/admin-auth";
import { sql } from "@/lib/db";
import { limpiarFallosDeMail } from "@/lib/panel-auth";

export const runtime = "nodejs";

const Body = z.object({ businessId: z.string().uuid() });

export async function POST(req: Request) {
  if (!(await puedeAdministrar(req))) {
    return Response.json({ ok: false, error: "No autorizado." }, { status: 401 });
  }

  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await req.json());
  } catch {
    return Response.json({ ok: false, error: "Falta el comercio." }, { status: 400 });
  }

  // El mismo generador que el `default` de la columna en db/schema.sql.
  const filas = (await sql()`
    update businesses
       set password_hash = null,
           password_set_at = null,
           panel_token = encode(gen_random_bytes(24), 'hex')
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
