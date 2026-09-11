/**
 * Entrar al panel: contraseñas, sesiones y recuperación.
 *
 * Tres decisiones que conviene no revertir sin leer el motivo:
 *
 * · **Las contraseñas van con scrypt, no con bcrypt.** scrypt viene adentro de
 *   Node, así que no suma una dependencia que después haya que mantener y que
 *   en un entorno serverless hay que compilar. Con los parámetros de abajo
 *   tarda del orden de cien milisegundos, que es exactamente lo que se busca:
 *   imperceptible cuando entrás vos, carísimo para el que prueba de a millones.
 *
 * · **De la sesión se guarda el hash, no el token.** El token viaja en la
 *   cookie del dueño; la base guarda su sha256. Si alguna vez se filtra una
 *   copia de la base, sirve para leer, no para entrar como otro. Vale lo mismo
 *   para los tokens de recuperación.
 *
 * · **El freno a la fuerza bruta cuenta por comercio, no por IP.** En Argentina
 *   una IP puede ser un barrio entero detrás de CGNAT: bloquearla dejaría
 *   afuera a comercios que no hicieron nada. Contando por comercio, el que se
 *   equivoca cinco veces se frena solo a sí mismo.
 */

import { scrypt, randomBytes, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { sql } from "./db";
import type { Business, Program } from "./db";

const scryptAsync = promisify(scrypt) as (
  clave: string | Buffer,
  sal: string | Buffer,
  largo: number,
) => Promise<Buffer>;

/** Nombre de la cookie de sesión. */
export const COOKIE = "fidy_panel";

/** Cuánto dura una sesión sin volver a pedir la contraseña. */
const DIAS_DE_SESION = 30;

/** Cuánto vale un link de recuperación. */
const HORAS_DE_RESET = 2;

/** Cuántos intentos fallidos antes de frenar, y por cuánto. */
const INTENTOS_ANTES_DE_FRENAR = 5;
const MINUTOS_DE_FRENO = 15;

/**
 * Cuánto tiempo sin intentos hace falta para que la cuenta vuelva a cero.
 *
 * El freno tiene que medir un arrebato —alguien probando contraseñas ahora
 * mismo— y no una suma histórica. Sin esta ventana, dos errores hoy y tres el
 * mes que viene frenan a un dueño que no hizo nada raro.
 */
const MINUTOS_DE_MEMORIA = 60;

/* -------------------------------------------------------------------------- */
/*  Contraseñas                                                                */
/* -------------------------------------------------------------------------- */

const LARGO_HASH = 64;

export async function hashearClave(clave: string): Promise<string> {
  const sal = randomBytes(16);
  const hash = await scryptAsync(clave.normalize("NFKC"), sal, LARGO_HASH);
  return `scrypt$${sal.toString("hex")}$${hash.toString("hex")}`;
}

export async function claveCoincide(clave: string, guardado: string | null): Promise<boolean> {
  if (!guardado) return false;
  const partes = guardado.split("$");
  if (partes.length !== 3 || partes[0] !== "scrypt") return false;

  const sal = Buffer.from(partes[1], "hex");
  const esperado = Buffer.from(partes[2], "hex");
  if (esperado.length !== LARGO_HASH) return false;

  const calculado = await scryptAsync(clave.normalize("NFKC"), sal, LARGO_HASH);
  // timingSafeEqual y no ===: comparar de a bytes filtra, por el tiempo que
  // tarda en cortar, cuántos caracteres del principio son correctos.
  return timingSafeEqual(calculado, esperado);
}

/** Las diez contraseñas que de verdad usa la gente acá. No es una lista seria. */
const OBVIAS = new Set([
  "12345678", "123456789", "1234567890", "contrasena", "contraseña",
  "password", "qwertyui", "11111111", "boca1234", "river1234",
]);

/**
 * Qué anda mal con una contraseña, o null si está bien.
 *
 * El mínimo es ocho. No pedimos mayúscula, número y símbolo a propósito: esas
 * reglas empujan a "Password1!" y a que la anoten en un papel al lado de la
 * caja, que es peor que una frase larga y fácil de recordar.
 */
export function loQueAndaMal(clave: string): string | null {
  if (clave.length < 8) return "La contraseña tiene que tener al menos 8 caracteres.";
  if (clave.length > 200) return "Esa contraseña es demasiado larga.";
  if (OBVIAS.has(clave.toLowerCase())) return "Esa contraseña es de las primeras que prueban. Poné otra.";
  if (/^(.)\1+$/.test(clave)) return "No puede ser el mismo carácter repetido.";
  return null;
}

/* -------------------------------------------------------------------------- */
/*  Mails                                                                      */
/* -------------------------------------------------------------------------- */

/** Normaliza para comparar: minúsculas y sin espacios de los costados. */
export function normalizarMail(mail: string): string {
  return mail.trim().toLowerCase();
}

export function mailValido(mail: string): boolean {
  const m = normalizarMail(mail);
  return m.length >= 5 && m.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m);
}

/* -------------------------------------------------------------------------- */
/*  Sesiones                                                                   */
/* -------------------------------------------------------------------------- */

function sha256(v: string): string {
  return createHash("sha256").update(v).digest("hex");
}

/**
 * Abre una sesión y devuelve el token que va en la cookie.
 * El que llama es responsable de escribir la cookie.
 */
export async function abrirSesion(businessId: string, userAgent?: string | null): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await sql()`
    insert into panel_sessions (business_id, token_hash, expires_at, user_agent)
    values (
      ${businessId},
      ${sha256(token)},
      now() + ${`${DIAS_DE_SESION} days`}::interval,
      ${(userAgent ?? "").slice(0, 200) || null}
    )
  `;
  return token;
}

/**
 * El comercio de una sesión viva, o null.
 *
 * De paso le corre el vencimiento hacia adelante. Sin esa renovación, los 30
 * días se cuentan desde que entró y no desde la última vez que usó el panel:
 * a todo comercio lo echaba a los 30 días exactos, usara el panel todos los
 * días o ninguno. Así, al que entra seguido no lo echa nunca, y al que
 * desapareció hace un mes sí.
 */
export async function comercioDeSesion(token: string | undefined): Promise<Business | null> {
  if (!token) return null;

  const filas = (await sql()`
    update panel_sessions
       set last_seen_at = now(),
           expires_at = now() + ${`${DIAS_DE_SESION} days`}::interval
     where token_hash = ${sha256(token)}
       and expires_at > now()
    returning business_id
  `) as Array<{ business_id: string }>;

  const businessId = filas[0]?.business_id;
  if (!businessId) return null;

  const negocios = (await sql()`
    select * from businesses where id = ${businessId} limit 1
  `) as Business[];
  return negocios[0] ?? null;
}

/** Cierra una sesión puntual. */
export async function cerrarSesion(token: string | undefined): Promise<void> {
  if (!token) return;
  await sql()`delete from panel_sessions where token_hash = ${sha256(token)}`;
}

/** Cierra todas las del comercio. Se usa al cambiar la contraseña. */
export async function cerrarTodasLasSesiones(businessId: string): Promise<void> {
  await sql()`delete from panel_sessions where business_id = ${businessId}`;
}

/** El token de sesión que trae la cookie, sin resolver el comercio. */
export async function tokenDeSesion(): Promise<string | undefined> {
  const jar = await cookies();
  return jar.get(COOKIE)?.value;
}

export interface SesionAbierta {
  id: string;
  desde: string;
  /**
   * Ya escrito: "recién", "hace 3 horas", "hace 2 días".
   *
   * Se arma acá, en el servidor, y no en el componente. Calculándolo en el
   * cliente el texto sale distinto en el HTML del servidor y en la hidratación
   * —pasaron milisegundos, o el navegador cruzó un minuto— y React tira un
   * error de hidratación en cada carga del panel.
   */
  cuando: string;
  /**
   * Cuándo entró, ya escrito. Va formateado acá por lo mismo que `cuando`:
   * Node y el navegador no arman los `Intl.DateTimeFormat` exactamente igual
   * —cambian los espacios y las abreviaturas de mes según la versión de ICU—
   * y esa diferencia sola alcanza para el error de hidratación.
   */
  desdeTexto: string;
  /** El aparato, en criollo: "iPhone", "Android", "Computadora". */
  aparato: string;
  /** La que está mirando esta pantalla ahora mismo. */
  esta: boolean;
}

const FECHA_ENTRADA = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Argentina/Buenos_Aires",
});

function haceCuanto(iso: string): string {
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 2) return "recién";
  if (min < 60) return `hace ${min} minutos`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} ${h === 1 ? "hora" : "horas"}`;
  const d = Math.floor(h / 24);
  return `hace ${d} ${d === 1 ? "día" : "días"}`;
}

/**
 * Traduce el user agent a algo que un dueño de café pueda reconocer.
 *
 * La cadena cruda no le sirve a nadie: "Mozilla/5.0 (iPhone; CPU iPhone OS
 * 17_5 like Mac OS X)…" no le dice a nadie si esa es su sesión o la del
 * empleado. "iPhone" y "hace 3 días" sí.
 */
function queAparato(ua: string | null): string {
  if (!ua) return "Desconocido";
  if (/iPhone|iPad|iPod/i.test(ua)) return "iPhone o iPad";
  if (/Android/i.test(ua)) return "Android";
  if (/Macintosh|Mac OS/i.test(ua)) return "Mac";
  if (/Windows/i.test(ua)) return "Computadora con Windows";
  if (/Linux/i.test(ua)) return "Computadora con Linux";
  return "Desconocido";
}

/** Las sesiones vivas del comercio, la de esta pantalla marcada. */
export async function sesionesDelComercio(
  businessId: string,
  tokenActual?: string,
): Promise<SesionAbierta[]> {
  const hashActual = tokenActual ? sha256(tokenActual) : "";
  const filas = (await sql()`
    select id, token_hash, created_at, last_seen_at, user_agent
      from panel_sessions
     where business_id = ${businessId} and expires_at > now()
     order by last_seen_at desc
  `) as Array<{
    id: string;
    token_hash: string;
    created_at: string;
    last_seen_at: string;
    user_agent: string | null;
  }>;

  return filas.map((f) => ({
    id: f.id,
    desde: f.created_at,
    cuando: haceCuanto(f.last_seen_at),
    desdeTexto: FECHA_ENTRADA.format(new Date(f.created_at)),
    aparato: queAparato(f.user_agent),
    esta: f.token_hash === hashActual,
  }));
}

/**
 * Cierra todas menos la que está mirando.
 *
 * Es el botón que sirve cuando alguien perdió el celular: cierra el resto sin
 * echarte a vos, que es lo que pasaría con "cerrar todas".
 */
export async function cerrarLasDemas(businessId: string, tokenActual: string): Promise<number> {
  const filas = (await sql()`
    delete from panel_sessions
     where business_id = ${businessId} and token_hash <> ${sha256(tokenActual)}
    returning id
  `) as unknown[];
  return filas.length;
}

/**
 * El comercio que está mirando, leyendo la cookie.
 * Es la puerta que usan las páginas del panel.
 */
export async function comercioConectado(): Promise<Business | null> {
  const jar = await cookies();
  return comercioDeSesion(jar.get(COOKIE)?.value);
}

/** Cómo se escribe la cookie de sesión. */
export function opcionesDeCookie() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DIAS_DE_SESION * 24 * 60 * 60,
  };
}

/* -------------------------------------------------------------------------- */
/*  La puerta                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * El comercio de una ruta `/panel/{token}`, ya autorizado, o null.
 *
 * La puerta de las doce rutas de API que escriben. Pide **siempre** una sesión
 * abierta, y de ese mismo comercio. El token de la URL dice a quién se le está
 * escribiendo; quién lo pide lo dice la cookie.
 *
 * Ojo con lo que NO hace, porque ya me equivoqué una vez acá: la ventana de
 * migración —mientras un comercio no tiene contraseña, su link viejo todavía
 * sirve— vale sólo para la PÁGINA, que con eso lo lleva a crear el acceso.
 * Aplicarla también acá dejaba abiertas todas las rutas que escriben, con el
 * token solo, para cualquier comercio que aún no hubiera elegido contraseña.
 * Que es exactamente el agujero que este login vino a tapar. Ver `porQueNoEntra`.
 */
export async function comercioAutorizado(token: string): Promise<Business | null> {
  const conectado = await comercioConectado();
  if (!conectado) return null;

  const negocios = (await sql()`
    select * from businesses where panel_token = ${token} limit 1
  `) as Business[];
  const comercio = negocios[0];
  if (!comercio) return null;

  return conectado.id === comercio.id ? comercio : null;
}

/** Por qué no se pudo entrar, para que la página sepa a dónde mandar. */
export type Portazo = "no-existe" | "falta-crear-acceso" | "falta-entrar" | "adelante";

export async function porQueNoEntra(
  token: string,
): Promise<{
  estado: Portazo;
  comercio: Business | null;
  programa: Program | null;
}> {
  const jar = await cookies();
  const tokenDeCookie = jar.get(COOKIE)?.value;
  const hashDeCookie = tokenDeCookie ? sha256(tokenDeCookie) : null;

  // El panel se abre en cada click con una consulta dinámica. Antes se hacía
  // una consulta para el comercio, otra para actualizar la sesión y otra para
  // volver a traer el comercio. El CTE mantiene la renovación de la sesión,
  // pero devuelve comercio y programa en el mismo viaje a Neon.
  const filas = (await sql()`
    with candidato as (
      select
        b.id as business_id,
        b.password_hash,
        to_jsonb(b) as business,
        to_jsonb(p) as program
        from businesses b
        left join lateral (
          select p.*
            from programs p
           where p.business_id = b.id and p.active
           order by p.created_at
           limit 1
        ) p on true
       where b.panel_token = ${token}
       limit 1
    ), sesion as (
      update panel_sessions ps
         set last_seen_at = now(),
             expires_at = now() + ${`${DIAS_DE_SESION} days`}::interval
       from candidato c
       where ps.token_hash = ${hashDeCookie}
         and ps.expires_at > now()
         and ps.business_id = c.business_id
         and c.password_hash is not null
       returning ps.business_id
    )
    select
      c.business,
      c.program,
      c.password_hash is null as falta_crear,
      exists (select 1 from sesion) as conectado
      from candidato c
  `) as Array<{
    business: Business;
    program: Program | null;
    falta_crear: boolean;
    conectado: boolean;
  }>;

  const fila = filas[0];
  if (!fila) {
    return { estado: "no-existe", comercio: null, programa: null };
  }
  if (fila.falta_crear) {
    return {
      estado: "falta-crear-acceso",
      comercio: fila.business,
      programa: fila.program,
    };
  }
  return {
    estado: fila.conectado ? "adelante" : "falta-entrar",
    comercio: fila.business,
    programa: fila.program,
  };
}

/* -------------------------------------------------------------------------- */
/*  Freno a la fuerza bruta                                                    */
/* -------------------------------------------------------------------------- */

export interface Freno {
  frenado: boolean;
  minutos: number;
}

/**
 * El freno se cuenta por MAIL, no por comercio, y esa es la parte importante.
 *
 * Contándolo por comercio sólo se frenaban los mails que existen, y entonces el
 * 429 pasaba a ser un detector: seis intentos contra una dirección y el código
 * de respuesta decía si ese local usa Fidy o no. Un mail inventado se frena
 * igual que uno real, así que la respuesta deja de contar nada.
 *
 * Se guarda el sha256 del mail. Esta tabla junta direcciones tipeadas en una
 * pantalla de login: la mayoría son de gente que se equivocó, y muchas ni
 * siquiera son de clientes nuestros.
 */
export async function frenoDelMail(mail: string): Promise<Freno> {
  return frenoDe(normalizarMail(mail));
}

/**
 * El mismo freno, para cualquier cosa que se pueda adivinar a fuerza bruta.
 *
 * La tabla se llama `login_intentos` y la columna `mail_hash` porque nació
 * para el login del panel, pero lo que guarda es el sha256 de una clave
 * cualquiera. Hoy la usan dos cosas: el mail del login y el PIN del mostrador
 * (con la clave `pin:{business_id}`). Renombrar la columna sería una migración
 * a mano para un nombre; el comentario sale más barato.
 *
 * Devuelve también cuántos fallos lleva, para que quien acierta pueda limpiar
 * sólo si hay algo que limpiar y no gastar un DELETE en cada venta.
 */
export async function frenoDe(clave: string): Promise<Freno & { fallidos: number }> {
  const filas = (await sql()`
    select bloqueado_hasta as hasta, fallidos from login_intentos
     where mail_hash = ${sha256(clave)}
  `) as Array<{ hasta: string | null; fallidos: number }>;

  const fila = filas[0];
  if (!fila) return { frenado: false, minutos: 0, fallidos: 0 };

  const faltan = fila.hasta ? new Date(fila.hasta).getTime() - Date.now() : 0;
  if (faltan <= 0) return { frenado: false, minutos: 0, fallidos: fila.fallidos };
  // Redondeado, no hacia arriba: recién frenado decía "esperá 16 minutos"
  // para un freno de quince, y eso se lee como un error de cuenta.
  return { frenado: true, minutos: Math.max(1, Math.round(faltan / 60000)), fallidos: fila.fallidos };
}

/**
 * Suma un intento fallido, y ANTES decide si la cuenta arranca de nuevo.
 *
 * Ese "arranca de nuevo" es lo importante, y no estaba: sin él, `fallidos` sólo
 * subía. Una vez llegado a cinco, cada intento posterior seguía cumpliendo la
 * condición del freno, así que un pedido cada quince minutos dejaba al comercio
 * bloqueado para siempre —96 por día, un cron de tres líneas— y el dueño con la
 * contraseña correcta comía 429 igual, porque el freno se mira antes de
 * verificar. Sin atacante pasaba lo mismo: el que se olvidó la clave probaba
 * cinco veces, esperaba, erraba una más y se comía otros quince minutos enteros.
 *
 * La cuenta vuelve a cero en dos casos, y los dos son la misma idea: que el
 * freno mida un arrebato y no una vida entera.
 *
 *   · Se venció el bloqueo. Cumplió los quince minutos: le tocan cinco intentos
 *     nuevos, no uno solo antes de volver a caer.
 *   · Pasó una hora desde el último intento. Tres errores el martes y dos el
 *     jueves no son alguien probando contraseñas, es alguien con mala memoria.
 */
export async function anotarFalloDeMail(mail: string): Promise<void> {
  return anotarFallo(normalizarMail(mail));
}

export async function anotarFallo(clave: string): Promise<void> {
  const h = sha256(clave);
  await sql()`
    insert into login_intentos (mail_hash, fallidos, bloqueado_hasta, visto_at)
    values (${h}, 1, null, now())
    on conflict (mail_hash) do update
      set fallidos = case
            when (login_intentos.bloqueado_hasta is not null
                  and login_intentos.bloqueado_hasta <= now())
              or login_intentos.visto_at < now() - ${`${MINUTOS_DE_MEMORIA} minutes`}::interval
            then 1
            else login_intentos.fallidos + 1
          end,
          visto_at = now(),
          bloqueado_hasta = case
            when (login_intentos.bloqueado_hasta is not null
                  and login_intentos.bloqueado_hasta <= now())
              or login_intentos.visto_at < now() - ${`${MINUTOS_DE_MEMORIA} minutes`}::interval
            then null
            when login_intentos.fallidos + 1 >= ${INTENTOS_ANTES_DE_FRENAR}
            then now() + ${`${MINUTOS_DE_FRENO} minutes`}::interval
            else login_intentos.bloqueado_hasta
          end
  `;
}

export async function limpiarFallosDeMail(mail: string): Promise<void> {
  return limpiarFallos(normalizarMail(mail));
}

export async function limpiarFallos(clave: string): Promise<void> {
  await sql()`delete from login_intentos where mail_hash = ${sha256(clave)}`;
}

/**
 * Barre los intentos viejos. Lo llama el cron diario.
 *
 * Sin esto la tabla crece para siempre con direcciones que alguien tipeó mal
 * una vez. Un día de memoria alcanza: el freno más largo dura quince minutos.
 */
export async function barrerIntentosViejos(): Promise<number> {
  const filas = (await sql()`
    delete from login_intentos where visto_at < now() - interval '1 day'
    returning mail_hash
  `) as unknown[];
  return filas.length;
}

/* -------------------------------------------------------------------------- */
/*  Recuperación                                                               */
/* -------------------------------------------------------------------------- */

/** Crea un link de recuperación y devuelve el token para armar la URL. */
export async function crearReset(businessId: string): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await sql()`
    insert into panel_resets (business_id, token_hash, expires_at)
    values (${businessId}, ${sha256(token)}, now() + ${`${HORAS_DE_RESET} hours`}::interval)
  `;
  return token;
}

/** El comercio de un token de recuperación vivo y sin usar, o null. */
export async function comercioDeReset(token: string): Promise<Business | null> {
  const filas = (await sql()`
    select business_id from panel_resets
     where token_hash = ${sha256(token)}
       and used_at is null
       and expires_at > now()
     limit 1
  `) as Array<{ business_id: string }>;

  const businessId = filas[0]?.business_id;
  if (!businessId) return null;

  const negocios = (await sql()`select * from businesses where id = ${businessId} limit 1`) as Business[];
  return negocios[0] ?? null;
}

/**
 * Cambia la contraseña con un token de recuperación.
 *
 * Marca el token como usado, cierra todas las sesiones abiertas y limpia el
 * freno. Lo de cerrar sesiones es el punto: si alguien entró con la contraseña
 * vieja, recuperarla lo tiene que echar. Si no, cambiarla no sirve de nada.
 */
export async function usarReset(token: string, claveNueva: string): Promise<boolean> {
  const comercio = await comercioDeReset(token);
  if (!comercio) return false;

  const hash = await hashearClave(claveNueva);

  await sql()`update panel_resets set used_at = now() where token_hash = ${sha256(token)}`;
  await sql()`
    update businesses
       set password_hash = ${hash}, password_set_at = now()
     where id = ${comercio.id}
  `;
  // Quien acaba de probar que es el dueño —llegó al mail— no tiene que esperar
  // los quince minutos que se ganó equivocándose antes.
  if (comercio.email) await limpiarFallosDeMail(comercio.email);
  await cerrarTodasLasSesiones(comercio.id);
  return true;
}
