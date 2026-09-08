/**
 * Cambiar el mail con el que se entra al panel.
 *
 *   PATCH /api/panel/{token}/mail   { clave, mail }
 *
 * Pide la contraseña porque esto no es un dato de contacto: es el usuario. Y
 * es, además, a dónde va a llegar el link de recuperación el día que el dueño
 * se olvide la contraseña. Quien pueda cambiarlo sin saber la clave se queda
 * con el local.
 *
 * Existe sobre todo por una razón chica y muy real: el dueño escribió mal su
 * mail al crear el acceso. Sin esta pantalla, ese error sólo lo arregla Santi a
 * mano desde el panel de agencia.
 */

import { z } from "zod";
import {
  comercioAutorizado,
  claveCoincide,
  mailValido,
  normalizarMail,
} from "@/lib/panel-auth";
import { sql } from "@/lib/db";

export const runtime = "nodejs";

const Body = z.object({
  clave: z.string().min(1).max(200),
  mail: z.string().trim().min(5).max(254),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const business = await comercioAutorizado(token);
  if (!business) {
    return Response.json(
      { ok: false, error: "Se cerró tu sesión, o el link no es válido. Volvé a entrar.", reason: "sin_acceso" },
      { status: 401 },
    );
  }

  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await req.json());
  } catch {
    return Response.json({ ok: false, error: "Revisá los datos." }, { status: 400 });
  }

  if (!(await claveCoincide(input.clave, business.password_hash))) {
    return Response.json({ ok: false, error: "Esa no es tu contraseña." }, { status: 400 });
  }

  const mail = normalizarMail(input.mail);
  if (!mailValido(mail)) {
    return Response.json({ ok: false, error: "Ese mail no parece válido." }, { status: 400 });
  }
  if (mail === normalizarMail(business.email ?? "")) {
    return Response.json({ ok: true, sinCambios: true, mail });
  }

  const ocupado = (await sql()`
    select 1 from businesses where lower(email) = ${mail} and id <> ${business.id} limit 1
  `) as unknown[];
  if (ocupado.length > 0) {
    return Response.json(
      { ok: false, error: "Ese mail ya está usado por otro local." },
      { status: 409 },
    );
  }

  await sql()`update businesses set email = ${mail} where id = ${business.id}`;

  return Response.json({ ok: true, mail });
}
