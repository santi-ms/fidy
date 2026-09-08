/**
 * Entrar al panel.
 *
 *   POST /api/panel/entrar   { mail, clave, destino? }
 *
 * Todo lo que sale de acá tiene que ser indistinguible entre un mail que es de
 * un comercio y uno que no: el mensaje, el código de respuesta y el tiempo. Si
 * alguno de los tres se separa, esta pantalla se convierte en un buscador de
 * comercios de Fidy: se prueban las direcciones que están en las biografías de
 * Instagram y se anota cuáles contestan distinto.
 *
 * Los tres se rompieron alguna vez, y por eso están comentados uno por uno:
 *
 *   · El mensaje. Siempre NO_ENTRA, aunque el comercio no exista o todavía no
 *     haya creado su acceso.
 *   · El código. El freno se cuenta por mail y no por comercio, así que el 429
 *     también le sale a una dirección inventada. Contándolo por comercio, el
 *     sexto intento devolvía 429 sólo para los mails de verdad, que era un
 *     detector perfecto y gratis.
 *   · El tiempo. La contraseña se verifica siempre, contra un señuelo cuando no
 *     hay comercio, y las dos ramas hacen la misma cantidad de consultas. No
 *     alcanza con emparejar el scrypt: dos viajes de más a la base se miden
 *     igual de bien.
 */

import { z } from "zod";
import { cookies } from "next/headers";
import { sql } from "@/lib/db";
import type { Business } from "@/lib/db";
import {
  claveCoincide,
  normalizarMail,
  abrirSesion,
  frenoDelMail,
  anotarFalloDeMail,
  limpiarFallosDeMail,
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

  // Los tres pasos van SIEMPRE en este orden y sin cortar en el medio, exista
  // ese mail o no. Cada rama termina haciendo la misma cantidad de consultas y
  // un scrypt: una consulta de freno, una de búsqueda, un scrypt, y una de
  // anotar o limpiar. Cortar antes en el caso "no existe" es lo que convertía
  // esta pantalla en un buscador de comercios de Fidy.

  // 1. El freno, por mail. Se frena igual una dirección inventada, así que el
  //    429 no dice si el mail es de alguien.
  const freno = await frenoDelMail(mail);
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

  // 2. Buscar.
  const filas = (await sql()`
    select * from businesses where lower(email) = ${mail} limit 1
  `) as Business[];
  const comercio = filas[0];

  // 3. Verificar, siempre. Sin comercio se compara contra un señuelo, para
  //    gastar los mismos cien milisegundos.
  const coincide = await claveCoincide(input.clave, comercio?.password_hash ?? SENUELO);

  if (!comercio || !comercio.password_hash || !coincide) {
    await anotarFalloDeMail(mail);
    return Response.json({ ok: false, error: NO_ENTRA }, { status: 401 });
  }

  await limpiarFallosDeMail(mail);

  const sesion = await abrirSesion(comercio.id, req.headers.get("user-agent"));
  const jar = await cookies();
  jar.set(COOKIE, sesion, opcionesDeCookie());

  // A dónde va lo decide el servidor, con el token que le corresponde a este
  // comercio. El `destino` del formulario no se usa: si se usara, un link
  // armado a mano mandaría a alguien recién autenticado a cualquier lado.
  return Response.json({ ok: true, volver: `/panel/${comercio.panel_token}` });
}
