/**
 * Quién puede entrar al panel de agencia.
 *
 *   POST  /api/admin/accesos   { nombre, email, clave }   → da acceso o cambia la clave
 *   PATCH /api/admin/accesos   { id }                     → se lo saca
 *
 * Se entra con una sesión de agencia o con el token de emergencia. Lo segundo
 * es lo que permite crear el PRIMER acceso: sin eso haría falta entrar para
 * poder crear al primero que entra.
 */

import { z } from "zod";
import {
  puedeAdministrar,
  usuarioConectado,
  guardarUsuario,
  desactivarUsuario,
  cuantosActivos,
  listarUsuarios,
} from "@/lib/admin-auth";
import { loQueAndaMal, mailValido, normalizarMail } from "@/lib/panel-auth";

export const runtime = "nodejs";

const Alta = z.object({
  nombre: z.string().min(2).max(80),
  email: z.string().min(3).max(160),
  clave: z.string().min(1).max(200),
});

export async function POST(req: Request) {
  if (!(await puedeAdministrar(req))) {
    return Response.json({ ok: false, error: "No autorizado." }, { status: 401 });
  }

  let input: z.infer<typeof Alta>;
  try {
    input = Alta.parse(await req.json());
  } catch {
    return Response.json({ ok: false, error: "Completá el nombre, el mail y la contraseña." }, { status: 400 });
  }

  if (!mailValido(input.email)) {
    return Response.json({ ok: false, error: "Ese mail no parece un mail." }, { status: 400 });
  }
  const problema = loQueAndaMal(input.clave);
  if (problema) return Response.json({ ok: false, error: problema }, { status: 400 });

  const usuario = await guardarUsuario(input.email, input.nombre, input.clave);
  return Response.json({ ok: true, usuario: { id: usuario.id, email: usuario.email } });
}

const Baja = z.object({ id: z.string().uuid() });

export async function PATCH(req: Request) {
  if (!(await puedeAdministrar(req))) {
    return Response.json({ ok: false, error: "No autorizado." }, { status: 401 });
  }

  let input: z.infer<typeof Baja>;
  try {
    input = Baja.parse(await req.json());
  } catch {
    return Response.json({ ok: false, error: "Falta decir a quién." }, { status: 400 });
  }

  /*
   * Dos frenos, y los dos existen porque el botón que llama a esto se puede
   * saltear: la interfaz ya los aplica, pero la interfaz no es la puerta.
   *
   * 1. Nadie se saca el acceso a sí mismo. Es un clic del que uno se arrepiente
   *    en el acto y que sólo se arregla con la llave de emergencia.
   * 2. No se saca el último acceso vivo. La cuenta quedaría sin nadie que pueda
   *    entrar por la puerta de todos los días.
   */
  const yo = await usuarioConectado();
  if (yo && yo.id === input.id) {
    return Response.json(
      { ok: false, error: "No te podés sacar el acceso a vos mismo. Pedíselo al otro socio." },
      { status: 409 },
    );
  }

  const usuarios = await listarUsuarios();
  const objetivo = usuarios.find((u) => u.id === input.id);
  if (!objetivo) return Response.json({ ok: false, error: "No existe ese acceso." }, { status: 404 });

  if (objetivo.activo && objetivo.password_hash && (await cuantosActivos()) <= 1) {
    return Response.json(
      { ok: false, error: "Es el único acceso que queda. Creá otro antes de sacar este." },
      { status: 409 },
    );
  }

  await desactivarUsuario(input.id);
  return Response.json({ ok: true });
}
