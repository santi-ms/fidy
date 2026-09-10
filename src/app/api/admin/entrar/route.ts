/**
 * Entrar al panel de agencia.
 *
 *   POST /api/admin/entrar   { email, clave }
 *
 * El freno por fuerza bruta es el MISMO que el del login de los comercios:
 * `login_intentos`, indexada por hash del mail. Compartirlo es deliberado, no
 * pereza. Quien prueba mil claves contra las dos puertas se frena una vez, y el
 * mensaje de error es idéntico venga de donde venga, así que probar un mail acá
 * no dice si ese mail existe como comercio.
 */

import { z } from "zod";
import { headers } from "next/headers";
import { cookies } from "next/headers";
import {
  abrirSesionAgencia,
  usuarioPorClave,
  COOKIE_AGENCIA,
  opcionesDeCookieAgencia,
} from "@/lib/admin-auth";
import { frenoDelMail, anotarFalloDeMail, limpiarFallosDeMail } from "@/lib/panel-auth";

export const runtime = "nodejs";

const Body = z.object({
  email: z.string().min(3).max(160),
  clave: z.string().min(1).max(200),
});

export async function POST(req: Request) {
  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await req.json());
  } catch {
    return Response.json({ ok: false, error: "Completá el mail y la contraseña." }, { status: 400 });
  }

  // El freno se consulta ANTES de tocar la contraseña. Al revés no serviría de
  // nada: quien está probando claves igual conseguiría que se las verifiquen.
  const freno = await frenoDelMail(input.email);
  if (freno.frenado) {
    return Response.json(
      {
        ok: false,
        error: `Demasiados intentos. Probá de nuevo en ${freno.minutos} ${freno.minutos === 1 ? "minuto" : "minutos"}.`,
      },
      { status: 429 },
    );
  }

  const usuario = await usuarioPorClave(input.email, input.clave);
  if (!usuario) {
    await anotarFalloDeMail(input.email);
    // Un solo mensaje para "ese mail no existe" y "esa clave está mal": si
    // fueran dos, esta pantalla diría quién tiene acceso al panel.
    return Response.json({ ok: false, error: "El mail o la contraseña no coinciden." }, { status: 401 });
  }

  await limpiarFallosDeMail(input.email);

  const cabeceras = await headers();
  const token = await abrirSesionAgencia(usuario.id, cabeceras.get("user-agent"));
  const jar = await cookies();
  jar.set(COOKIE_AGENCIA, token, opcionesDeCookieAgencia());

  return Response.json({ ok: true });
}
