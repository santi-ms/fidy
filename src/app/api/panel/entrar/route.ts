/**
 * Entrar al panel.
 *
 *   POST /api/panel/entrar   { mail, clave, destino? }
 *
 * El mensaje de error es siempre el mismo, exista el mail o no, y aunque el
 * comercio todavía no haya creado su acceso. Distinguirlos serviría para
 * averiguar qué comercios usan Fidy probando direcciones.
 *
 * La contraseña se verifica igual cuando el mail no existe, contra un hash
 * inventado. Sin eso, la respuesta vuelve instantánea para un mail que no está
 * y tarda cien milisegundos para uno que sí, y esa diferencia se mide.
 */

import { z } from "zod";
import { cookies } from "next/headers";
import { sql } from "@/lib/db";
import type { Business } from "@/lib/db";
import {
  claveCoincide,
  normalizarMail,
  abrirSesion,
  estaFrenado,
  anotarFallo,
  limpiarFallos,
  COOKIE,
  opcionesDeCookie,
} from "@/lib/panel-auth";

export const runtime = "nodejs";

const Body = z.object({
  mail: z.string().trim().min(1).max(254),
  clave: z.string().min(1).max(200),
  // Se acepta y se ignora: cada comercio tiene un solo panel, así que a dónde
  // va después de entrar lo decide el servidor y no el formulario. Queda en el
  // esquema para que mandarlo no sea un error de validación.
  destino: z.string().max(200).nullable().optional(),
});

const NO_ENTRA = "El mail o la contraseña no coinciden.";

/** Hash con la forma correcta y sin contraseña detrás, sólo para gastar tiempo. */
const SENUELO = "scrypt$" + "0".repeat(32) + "$" + "0".repeat(128);

export async function POST(req: Request) {
  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await req.json());
  } catch {
    return Response.json({ ok: false, error: "Revisá los datos." }, { status: 400 });
  }

  const mail = normalizarMail(input.mail);
  const filas = (await sql()`
    select * from businesses where lower(email) = ${mail} limit 1
  `) as Business[];
  const comercio = filas[0];

  if (!comercio || !comercio.password_hash) {
    await claveCoincide(input.clave, SENUELO);
    return Response.json({ ok: false, error: NO_ENTRA }, { status: 401 });
  }

  const freno = await estaFrenado(comercio.id);
  if (freno.frenado) {
    return Response.json(
      {
        ok: false,
        error: `Probaste varias veces seguidas. Esperá ${freno.minutos} ${
          freno.minutos === 1 ? "minuto" : "minutos"
        } y volvé a intentar.`,
      },
      { status: 429 },
    );
  }

  if (!(await claveCoincide(input.clave, comercio.password_hash))) {
    await anotarFallo(comercio.id);
    return Response.json({ ok: false, error: NO_ENTRA }, { status: 401 });
  }

  await limpiarFallos(comercio.id);

  const sesion = await abrirSesion(comercio.id, req.headers.get("user-agent"));
  const jar = await cookies();
  jar.set(COOKIE, sesion, opcionesDeCookie());

  // A dónde va lo decide el servidor, con el token que le corresponde a este
  // comercio. El `destino` del formulario no se usa: si se usara, un link
  // armado a mano mandaría a alguien recién autenticado a cualquier lado.
  return Response.json({ ok: true, volver: `/panel/${comercio.panel_token}` });
}
