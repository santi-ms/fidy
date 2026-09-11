/**
 * Alta y administración de comercios.
 *
 * Es el circuito que usás vos, no el comercio. Dar de alta un cliente nuevo
 * tiene que ser una pantalla de dos minutos, no un rato de SQL: si cada venta
 * exige tocar la base a mano, el negocio no pasa de tres clientes.
 *
 * Crear un comercio implica seis cosas que van juntas o no van: el comercio,
 * su programa, un empleado con PIN, las campañas automáticas por defecto, la
 * clase en Google Wallet y el link del panel. Acá se hacen todas de una.
 */

import { randomUUID } from "node:crypto";
import { sql, type ProgramType, type Tier } from "./db";
import type { PlanId } from "./plans";
import { slugify } from "./ids";
import { hasGoogleWallet } from "./env";
import * as google from "./google-wallet";
import { urlFoto } from "./foto";
import { urlLogo } from "./logo";
import type { StampIcon } from "./stamp-image";

/* -------------------------------------------------------------------------- */
/*  Acceso                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * El panel de agencia se abre con un token largo, igual que el del comercio.
 * Va en una variable de entorno y no en la base: es una sola persona, y así no
 * hay una tabla de usuarios que mantener ni una contraseña que se filtre.
 */
export function adminTokenIsValid(token: string): boolean {
  const expected = process.env.ADMIN_TOKEN?.trim();
  if (!expected || expected.length < 16) return false;
  if (token.length !== expected.length) return false;

  // Comparación en tiempo constante: el token es la única llave del panel.
  let diff = 0;
  for (let i = 0; i < token.length; i++) {
    diff |= token.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

/* -------------------------------------------------------------------------- */
/*  Listado                                                                    */
/* -------------------------------------------------------------------------- */

export interface BusinessSummary {
  id: string;
  slug: string;
  name: string;
  phone: string | null;
  brand_color: string;
  status: string;
  panel_token: string;
  plan: PlanId;
  /** Para poder contestar "con que mail me anote" sin tocar nada. */
  email: string | null;
  /** Lo que dijo Mercado Pago la última vez: authorized, pending, paused, cancelled. */
  mp_status: string | null;
  paid_until: string | null;
  /** Los datos de la factura, cargados por el dueño al pagar. */
  cuit: string | null;
  legal_name: string | null;
  iva_condicion: string | null;
  factura_email: string | null;
  created_at: string;
  /** Null mientras el comercio no haya creado su acceso al panel. */
  password_set_at: string | null;
  program_name: string | null;
  program_type: ProgramType | null;
  google_class_id: string | null;
  /** Si el dueño se cargó solo desde /registro, sin que nadie lo mirara antes. */
  self_signup: boolean;
  /** Cuándo se cambió el nombre a sí mismo. Null si nunca. */
  renamed_at: string | null;
  customers: number;
  cards: number;
  scans_30d: number;
  rewards: number;
  last_activity: string | null;
}

/** Todos los comercios con sus números, en una sola consulta. */
export async function listBusinesses(): Promise<BusinessSummary[]> {
  return (await sql()`
    select
      b.id, b.slug, b.name, b.phone, b.brand_color, b.status,
      b.panel_token, b.created_at, b.self_signup, b.renamed_at,
      b.password_set_at, b.plan, b.email,
      b.mp_status, b.paid_until, b.cuit, b.legal_name, b.iva_condicion, b.factura_email,
      p.name              as program_name,
      p.type              as program_type,
      p.google_class_id,
      (select count(*)::int from customers c where c.business_id = b.id) as customers,
      (select count(*)::int from cards ca
         join programs pp on pp.id = ca.program_id
        where pp.business_id = b.id)                                     as cards,
      (select count(*)::int from transactions t
        where t.business_id = b.id
          and t.kind in ('stamp','points')
          and t.created_at >= now() - interval '30 days')                as scans_30d,
      (select coalesce(sum(ca.redeemed_count), 0)::int from cards ca
         join programs pp on pp.id = ca.program_id
        where pp.business_id = b.id)                                     as rewards,
      (select max(t.created_at) from transactions t
        where t.business_id = b.id)                                      as last_activity
    from businesses b
    left join lateral (
      select * from programs
       where business_id = b.id and active
       order by created_at
       limit 1
    ) p on true
    order by b.created_at desc
  `) as BusinessSummary[];
}

/* -------------------------------------------------------------------------- */
/*  Alta                                                                       */
/* -------------------------------------------------------------------------- */

export interface NewBusinessInput {
  name: string;
  slug?: string;
  phone?: string;
  address?: string;
  city?: string;
  brandColor?: string;
  textColor?: string;
  logoUrl?: string;
  lat?: number;
  lng?: number;

  programType: ProgramType;
  programName: string;
  stampsRequired?: number;
  rewardText?: string;
  stampIcon?: StampIcon;
  pointsPerUnit?: number;
  tiers?: Tier[];
  monthlyQuota?: number;
  initialBalance?: number;

  /** PIN del primer empleado. Si no viene, se genera uno. */
  staffPin?: string;

  /**
   * Si el dueño se cargó solo desde /registro. Los que llegaron así son los
   * únicos que nadie miró antes de que existieran, y en el panel de agencia se
   * muestran aparte por eso.
   */
  selfSignup?: boolean;
  /** IP del alta pública, para el tope por IP. */
  signupIp?: string;
}

export interface NewBusinessResult {
  businessId: string;
  slug: string;
  panelToken: string;
  staffPin: string;
  programId: string;
  googleClassId: string | null;
  googleError: string | null;
}

/**
 * Campañas que arrancan activas en todo comercio nuevo.
 *
 * El texto depende del tipo de programa. Antes había uno solo, escrito para
 * sellos, y salía igual para los seis: a un cliente de cashback le llegaba
 * "te guardamos tu tarjeta con los sellos que ya tenías" —sellos que su tarjeta
 * no tiene— y a uno de gift card "te faltan 3 sellos para tu premio". Un
 * mensaje así no es un detalle de redacción: le dice al cliente que el comercio
 * no sabe qué le vendió.
 *
 * `near_reward` sólo existe en sellos: el cron la filtra por tipo, así que en
 * los otros cinco no se crea y no queda una campaña muerta en el panel.
 */
export function campaniasPorDefecto(type: ProgramType) {
  const seFue =
    type === "stamps"
      ? "{nombre}, hace rato no te vemos por {comercio}. Te guardamos tu tarjeta con los sellos que ya tenías."
      : type === "giftcard"
        ? "{nombre}, hace rato no te vemos por {comercio}. Tu tarjeta de regalo te sigue esperando con su saldo."
        : type === "cashback"
          ? "{nombre}, hace rato no te vemos por {comercio}. Tenés saldo a favor para usar cuando vuelvas."
          : type === "points"
            ? "{nombre}, hace rato no te vemos por {comercio}. Tus puntos siguen ahí."
            : type === "membership"
              ? "{nombre}, hace rato no te vemos por {comercio}. Tu abono sigue activo."
              : "{nombre}, hace rato no te vemos por {comercio}. Tu descuento te sigue esperando.";

  const campanias = [
    {
      kind: "inactive",
      name: "Hace rato que no venís",
      message: seFue,
      inactive_days: 30,
      stamps_left: null as number | null,
    },
    {
      kind: "birthday",
      name: "Cumpleaños",
      message: "¡Feliz cumple, {nombre}! Pasá por {comercio} que te invitamos algo.",
      inactive_days: null as number | null,
      stamps_left: null as number | null,
    },
  ];

  if (type === "stamps") {
    campanias.splice(1, 0, {
      kind: "near_reward",
      name: "A un paso del premio",
      message: "{nombre}, te faltan {faltan} sellos para {premio}. Te esperamos.",
      inactive_days: null as number | null,
      stamps_left: 2,
    });
  }

  return campanias;
}

/** PIN de cuatro dígitos, sin secuencias obvias. */
function randomPin(): string {
  const malos = new Set(["0000", "1111", "1234", "1212", "4321", "2222"]);
  for (;;) {
    const pin = String(Math.floor(Math.random() * 10000)).padStart(4, "0");
    if (!malos.has(pin)) return pin;
  }
}

/**
 * Un slug que no choque con otro comercio ya cargado.
 *
 * Una sola consulta, no cuarenta. La versión anterior probaba candidato por
 * candidato con un SELECT cada vez, y contra Neon cada SELECT es un viaje HTTP
 * completo: cuarenta comercios llamados "Cafe" costaban cuarenta viajes para
 * dar de alta al cuarenta y uno. Con el alta abierta al público eso deja de ser
 * lentitud y pasa a ser una forma de hacerte gastar plata.
 *
 * `slugify` sólo produce letras, números y guiones, así que el `like` no puede
 * traer comodines por accidente.
 */
async function freeSlug(base: string): Promise<string> {
  const root = slugify(base) || "comercio";

  const filas = (await sql()`
    select slug from businesses
     where slug = ${root} or slug like ${root + "-%"}
  `) as Array<{ slug: string }>;

  const tomados = new Set(filas.map((f) => f.slug));
  if (!tomados.has(root)) return root;

  for (let i = 2; i < 200; i++) {
    const candidato = `${root}-${i}`;
    if (!tomados.has(candidato)) return candidato;
  }

  // Doscientos comercios con el mismo nombre es imposible de buena fe.
  return `${root}-${Date.now().toString(36)}`;
}

/**
 * Crea un comercio completo y lo deja listo para operar.
 *
 * La clase de Google se intenta al final y su error no aborta el alta: si
 * Google está caído, el comercio ya existe y la clase se puede reintentar,
 * pero perder los datos cargados obligaría a tipear todo de nuevo.
 */
/**
 * Las condiciones que se leen en el reverso de la tarjeta.
 *
 * Vive acá y no adentro del alta porque el comercio puede cambiar el premio y
 * la cantidad de sellos desde su panel, y las dos cosas están escritas en esta
 * frase. Cuando estaba duplicada, `retryGoogleClass` no la mandaba: el dueño
 * pasaba de 10 sellos a 6, la tarjeta mostraba 6, y el reverso seguía diciendo
 * "al llegar a 10" para siempre.
 */
export function condicionesDelPrograma(p: {
  type: ProgramType;
  stamps_required?: number | null;
  reward_text?: string | null;
}): string | undefined {
  if (p.type !== "stamps" || !p.stamps_required) return undefined;
  return (
    `Sumá un sello por cada compra. Al llegar a ${p.stamps_required}, ` +
    `${p.reward_text ?? "te llevás tu premio"}. Mostrá el código en la caja.`
  );
}

export async function createBusiness(
  input: NewBusinessInput
): Promise<NewBusinessResult> {
  const pin = input.staffPin?.trim() || randomPin();

  // Los identificadores se generan acá y no en la base. No es capricho: la
  // transacción por HTTP de Neon manda todas las sentencias juntas y no deja
  // leer el resultado de una para armar la siguiente, así que sin los ids de
  // antemano no se puede insertar el programa referenciando al comercio dentro
  // de la misma transacción.
  const businessId = randomUUID();
  const programId = randomUUID();

  // El slug se calcula afuera y puede quedar viejo entre que se elige y se
  // inserta. La columna es única, así que en ese caso la transacción entera
  // falla y se vuelve a intentar con el siguiente libre: nunca quedan dos
  // comercios con el mismo slug ni un comercio a medio crear.
  let slug = "";
  let panelToken = "";

  for (let intento = 0; ; intento++) {
    slug = await freeSlug(input.slug || input.name);

    try {
      const sqlc = sql();
      const [creado] = (await sqlc.transaction([
        sqlc`
          insert into businesses
            (id, slug, name, phone, address, city, brand_color, text_color,
             logo_url, lat, lng, status, self_signup, signup_ip)
          values
            (${businessId}, ${slug}, ${input.name.trim()}, ${input.phone || null},
             ${input.address || null}, ${input.city || null},
             ${input.brandColor || "#1C1A17"}, ${input.textColor || "#FFFFFF"},
             ${input.logoUrl || null}, ${input.lat ?? null}, ${input.lng ?? null},
             'trial', ${input.selfSignup ?? false}, ${input.signupIp || null})
          returning panel_token
        `,
        sqlc`
          insert into programs
            (id, business_id, type, name, stamps_required, reward_text, stamp_icon,
             points_per_unit, tiers, monthly_quota, initial_balance, active)
          values
            (${programId}, ${businessId}, ${input.programType}, ${input.programName.trim()},
             ${input.stampsRequired ?? null}, ${input.rewardText || null},
             ${input.stampIcon ?? "circle"},
             ${input.pointsPerUnit ?? null},
             ${input.tiers ? JSON.stringify(input.tiers) : null}::jsonb,
             ${input.monthlyQuota ?? null}, ${input.initialBalance ?? null}, true)
        `,
        sqlc`
          insert into staff (business_id, name, pin, role, active)
          values (${businessId}, 'Mostrador', ${pin}, 'owner', true)
        `,
        ...campaniasPorDefecto(input.programType).map(
          (c) => sqlc`
            insert into campaigns
              (business_id, program_id, name, message, kind, inactive_days,
               stamps_left, active)
            values
              (${businessId}, ${programId}, ${c.name}, ${c.message}, ${c.kind},
               ${c.inactive_days}, ${c.stamps_left}, true)
          `
        ),
      ])) as [Array<{ panel_token: string }>, ...unknown[]];

      panelToken = creado[0].panel_token;
      break;
    } catch (err) {
      const choque =
        String((err as Error).message).includes("businesses_slug_key") ||
        String((err as { code?: string }).code) === "23505";

      if (choque && intento < 3) continue;
      throw err;
    }
  }

  /* --- Google Wallet ---------------------------------------------------- */

  // Va afuera de la transacción a propósito, y last. Es una llamada de red a un
  // tercero: meterla adentro dejaría una transacción de base abierta esperando
  // a Google, y si Google está caído perderíamos todo lo tipeado. Al revés, el
  // comercio ya existe y la clase se reintenta con retryGoogleClass().
  let googleClassId: string | null = null;
  let googleError: string | null = null;

  if (hasGoogleWallet()) {
    try {
      const suffix = `${slug}-${input.programType}`;
      await google.upsertClass({
        suffix,
        issuerName: input.name.trim(),
        programName: input.programName.trim(),
        logoUri: input.logoUrl || `${process.env.NEXT_PUBLIC_SITE_URL}/logo.png`,
        backgroundColor: input.brandColor || "#1C1A17",
        termsBody: condicionesDelPrograma({
          type: input.programType,
          stamps_required: input.stampsRequired,
          reward_text: input.rewardText,
        }),
        locations:
          input.lat != null && input.lng != null
            ? [{ lat: input.lat, lng: input.lng }]
            : undefined,
      });

      googleClassId = google.classId(suffix);
      await sql()`
        update programs
           set google_class_id = ${googleClassId}, google_class_synced_at = now()
         where id = ${programId}
      `;
    } catch (err) {
      googleError = (err as Error).message;
      console.error("[admin] no se pudo crear la clase en Google:", err);
    }
  }

  return {
    businessId,
    slug,
    panelToken,
    staffPin: pin,
    programId,
    googleClassId,
    googleError,
  };
}

/* -------------------------------------------------------------------------- */
/*  Reintento de la clase de Google                                            */
/* -------------------------------------------------------------------------- */

/** Vuelve a crear la clase de un comercio que quedó sin ella. */
export async function retryGoogleClass(businessId: string): Promise<string> {
  const rows = (await sql()`
    select b.slug, b.name, b.brand_color, b.logo_url, b.lat, b.lng,
           b.hero_url, b.hero_version, b.hero_mime,
           b.logo_version, b.logo_mime,
           b.phone, b.phone_public,
           p.id as program_id, p.type, p.name as program_name,
           p.stamps_required, p.reward_text
      from businesses b
      join programs p on p.business_id = b.id and p.active
     where b.id = ${businessId}
     order by p.created_at
     limit 1
  `) as Array<{
    slug: string;
    name: string;
    brand_color: string;
    logo_url: string | null;
    lat: number | null;
    lng: number | null;
    hero_url: string | null;
    hero_version: number;
    hero_mime: string | null;
    logo_version: number;
    logo_mime: string | null;
    phone: string | null;
    phone_public: boolean;
    program_id: string;
    type: ProgramType;
    program_name: string;
    stamps_required: number | null;
    reward_text: string | null;
  }>;

  const b = rows[0];
  if (!b) throw new Error("No existe ese comercio o no tiene programa activo.");

  const suffix = `${b.slug}-${b.type}`;
  await google.upsertClass({
    suffix,
    issuerName: b.name,
    programName: b.program_name,
    // El logo del comercio si lo subió, el nuestro si no. Google lo recorta en
    // círculo, así que `urlLogo` sirve la versión ya centrada en el área segura
    // y sobre su fondo. Ver src/lib/logo.ts.
    logoUri: urlLogo(b, "google") ?? `${process.env.NEXT_PUBLIC_SITE_URL}/logo.png`,
    backgroundColor: b.brand_color,
    // La franja del comercio. Va en la CLASE y no en cada objeto: así una sola
    // llamada actualiza las trescientas tarjetas del local, en vez de
    // trescientas llamadas contra un límite de veinte por segundo.
    heroUri: urlFoto(b) ?? undefined,
    // Faltaba. Sin esto, cambiar el premio o la cantidad de sellos desde el
    // panel dejaba el reverso de la tarjeta con el texto viejo: PATCH no toca
    // lo que no le mandás.
    termsBody: condicionesDelPrograma(b),
    // El link de contacto en la tarjeta. Sólo si el dueño lo hizo público:
    // para muchos ese número es su celular personal, y que esté cargado no
    // significa que haya querido ponerlo en la billetera de sus clientes.
    phone: b.phone_public && b.phone ? b.phone : undefined,
    locations:
      b.lat != null && b.lng != null ? [{ lat: b.lat, lng: b.lng }] : undefined,
  });

  const classId = google.classId(suffix);
  await sql()`
    update programs
       set google_class_id = ${classId}, google_class_synced_at = now()
     where id = ${b.program_id}
  `;
  return classId;
}

/**
 * Cómo le fue a los avisos automáticos en la última corrida.
 *
 * Es la única señal de que el cron está vivo. Si un día se rota CRON_SECRET,
 * un deploy rompe la ruta o Vercel deja de dispararlo, los avisos dejan de
 * salir y el sitio se ve perfecto: no hay pantalla que se ponga fea. Esta
 * línea es esa pantalla. La fecha sale de `campaigns.last_run_at`, que el cron
 * escribe al terminar; los números, de `notifications` del día de esa corrida.
 */
export async function ultimaCorridaDeAvisos(): Promise<{
  cuando: string | null;
  enviados: number;
  fallados: number;
} | null> {
  const filas = (await sql()`
    with corrida as (
      select max(last_run_at) as cuando from campaigns where kind <> 'manual'
    )
    select
      corrida.cuando,
      (select count(*)::int from notifications n
        join campaigns cp on cp.id = n.campaign_id
       where cp.kind <> 'manual' and n.status = 'sent'
         and n.created_at >= corrida.cuando - interval '1 hour') as enviados,
      (select count(*)::int from notifications n
        join campaigns cp on cp.id = n.campaign_id
       where cp.kind <> 'manual' and n.status = 'failed'
         and n.created_at >= corrida.cuando - interval '1 hour') as fallados
      from corrida
  `) as Array<{ cuando: string | null; enviados: number; fallados: number }>;
  const f = filas[0];
  if (!f || !f.cuando) return null;
  return { cuando: f.cuando, enviados: f.enviados, fallados: f.fallados };
}
