/**
 * Entrar al panel de agencia con mail y contraseña.
 *
 * Reemplaza a `/admin/{ADMIN_TOKEN}`, donde la dirección era la contraseña. El
 * token no desaparece: queda como llave de emergencia y como forma de crear el
 * primer acceso, que si no sería un problema del huevo y la gallina.
 *
 * Casi todo el trabajo fino —hashear con scrypt, comparar en tiempo constante,
 * el freno por fuerza bruta, qué le falta a una contraseña— ya estaba resuelto
 * para el login de los comercios y se importa de `panel-auth`. Acá vive
 * solamente lo que es distinto: sobre qué tablas trabaja y qué cookie usa.
 */

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { sql } from "./db";
import {
  claveCoincide,
  hashearClave,
  normalizarMail,
  opcionesDeCookie,
} from "./panel-auth";

/** Cookie propia, distinta de la del comercio: son dos sesiones distintas. */
export const COOKIE_AGENCIA = "fidy_agencia";

/**
 * Catorce días, contra los treinta del comercio.
 *
 * Esta sesión abre la cartera entera —los teléfonos de todos los clientes de
 * todos los comercios— así que dura menos. Se renueva sola con el uso, de modo
 * que quien entra seguido no la ve vencer nunca.
 */
const DIAS_DE_SESION = 14;

export interface UsuarioAgencia {
  id: string;
  email: string;
  nombre: string;
  password_hash: string | null;
  activo: boolean;
  creado_at: string;
  ultimo_acceso_at: string | null;
}

function sha256(v: string): string {
  return createHash("sha256").update(v).digest("hex");
}

/* -------------------------------------------------------------------------- */
/*  Sesión                                                                     */
/* -------------------------------------------------------------------------- */

export async function abrirSesionAgencia(
  usuarioId: string,
  userAgent?: string | null,
): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await sql()`
    insert into agencia_sesiones (token_hash, usuario_id, user_agent, expires_at)
    values (${sha256(token)}, ${usuarioId}, ${userAgent ?? null},
            now() + ${`${DIAS_DE_SESION} days`}::interval)
  `;
  await sql()`update agencia_usuarios set ultimo_acceso_at = now() where id = ${usuarioId}`;
  return token;
}

/**
 * Quién está conectado, si es que hay alguien.
 *
 * La consulta renueva el vencimiento en el mismo viaje en que lee al usuario:
 * es una sola ida a la base y hace que la sesión se estire sola con el uso.
 * Filtra por `activo` acá adentro para que desactivar a alguien lo saque en el
 * acto, sin esperar a que le venza la sesión.
 */
export async function usuarioConectado(): Promise<UsuarioAgencia | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE_AGENCIA)?.value;
  if (!token) return null;

  const filas = (await sql()`
    with viva as (
      update agencia_sesiones s
         set last_seen_at = now(),
             expires_at = now() + ${`${DIAS_DE_SESION} days`}::interval
       where s.token_hash = ${sha256(token)}
         and s.expires_at > now()
      returning s.usuario_id
    )
    select u.*
      from viva
      join agencia_usuarios u on u.id = viva.usuario_id
     where u.activo
  `) as UsuarioAgencia[];

  return filas[0] ?? null;
}

export async function cerrarSesionAgencia(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE_AGENCIA)?.value;
  if (token) await sql()`delete from agencia_sesiones where token_hash = ${sha256(token)}`;
}

export function opcionesDeCookieAgencia() {
  return opcionesDeCookie();
}

/* -------------------------------------------------------------------------- */
/*  Entrar                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Busca al usuario y comprueba la clave.
 *
 * Devuelve null tanto si el mail no existe como si la clave está mal, y hace el
 * mismo trabajo en los dos casos: cuando no hay usuario igual se compara contra
 * un hash señuelo. Si no, el tiempo de respuesta diría cuáles de los mails
 * probados existen.
 */
export async function usuarioPorClave(
  mail: string,
  clave: string,
): Promise<UsuarioAgencia | null> {
  const email = normalizarMail(mail);
  const filas = (await sql()`
    select * from agencia_usuarios where email = ${email} and activo limit 1
  `) as UsuarioAgencia[];

  const usuario = filas[0];
  if (!usuario?.password_hash) {
    await claveCoincide(clave, SENUELO);
    return null;
  }
  return (await claveCoincide(clave, usuario.password_hash)) ? usuario : null;
}

/**
 * Un hash con forma de hash contra el que comparar cuando no hay usuario.
 *
 * Se arma una vez al arrancar el proceso. Nunca va a coincidir con nada: la
 * clave que lo generó es un azar que no quedó guardado en ningún lado.
 */
const SENUELO = (() => {
  const sal = randomBytes(16).toString("hex");
  return `scrypt$${sal}$${randomBytes(64).toString("hex")}`;
})();

/* -------------------------------------------------------------------------- */
/*  Administrar los accesos                                                    */
/* -------------------------------------------------------------------------- */

export async function listarUsuarios(): Promise<UsuarioAgencia[]> {
  return (await sql()`
    select * from agencia_usuarios order by creado_at
  `) as UsuarioAgencia[];
}

/**
 * Da de alta a alguien, o le cambia la clave si ya estaba.
 *
 * Sirve para las dos cosas que hacen falta y son la misma: Santi creándose su
 * propio acceso la primera vez, y Santi creándole el acceso al socio con una
 * clave que le pasa por WhatsApp para que la cambie después.
 */
export async function guardarUsuario(
  mail: string,
  nombre: string,
  clave: string,
): Promise<UsuarioAgencia> {
  const email = normalizarMail(mail);
  const hash = await hashearClave(clave);
  const filas = (await sql()`
    insert into agencia_usuarios (email, nombre, password_hash)
    values (${email}, ${nombre.trim()}, ${hash})
    on conflict (email) do update
      set password_hash = excluded.password_hash,
          nombre = excluded.nombre,
          activo = true
    returning *
  `) as UsuarioAgencia[];
  return filas[0];
}

/**
 * Le saca el acceso a alguien.
 *
 * Le cierra además todas las sesiones abiertas. Sin eso, desactivarlo no haría
 * nada hasta que le venciera la que ya tiene, que es justo lo que uno no quiere
 * el día que necesita sacarle el acceso a alguien.
 */
export async function desactivarUsuario(id: string): Promise<void> {
  await sql()`update agencia_usuarios set activo = false where id = ${id}`;
  await sql()`delete from agencia_sesiones where usuario_id = ${id}`;
}

/** Cuántos accesos quedan vivos. Se usa para no dejar la cuenta sin nadie. */
export async function cuantosActivos(): Promise<number> {
  const filas = (await sql()`
    select count(*)::int as n from agencia_usuarios where activo and password_hash is not null
  `) as Array<{ n: number }>;
  return filas[0]?.n ?? 0;
}

/* -------------------------------------------------------------------------- */
/*  La puerta, para las rutas que escriben                                     */
/* -------------------------------------------------------------------------- */

/**
 * ¿Quien manda esta petición puede tocar la cartera?
 *
 * Vale de las dos formas: una sesión de agencia abierta, o el token viejo en la
 * cabecera. El token se queda por dos motivos: es la llave de emergencia
 * cuando alguien se queda afuera, y es lo que permite crear el primer acceso
 * cuando todavía no hay ninguno.
 */
export async function puedeAdministrar(req: Request): Promise<boolean> {
  if (await usuarioConectado()) return true;

  const enviado = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  return tokenDeEmergenciaValido(enviado);
}

/** El token de emergencia, comparado en tiempo constante. */
export function tokenDeEmergenciaValido(token: string): boolean {
  const esperado = process.env.ADMIN_TOKEN?.trim();
  if (!esperado || esperado.length < 16) return false;
  if (token.length !== esperado.length) return false;
  return timingSafeEqual(Buffer.from(token), Buffer.from(esperado));
}
