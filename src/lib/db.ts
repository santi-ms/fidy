/**
 * Acceso a la base.
 *
 * Postgres sobre Neon, con SQL escrito a mano. No hay ORM a propósito: las
 * consultas de este sistema son pocas y específicas, y el SQL directo se lee
 * mejor que tres capas de abstracción para terminar haciendo lo mismo.
 *
 * Todas las consultas usan plantillas etiquetadas, que parametrizan los valores
 * automáticamente. Nunca concatenar strings acá adentro.
 */

import { neon } from "@neondatabase/serverless";
import type { StampIcon } from "./stamp-image";

function connectionString(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "Falta DATABASE_URL. Copiá .env.example a .env.local y pegá la cadena de " +
        "conexión de Neon. Ver README."
    );
  }
  return url;
}

let client: ReturnType<typeof neon> | null = null;

/** Cliente SQL. Se crea una sola vez por proceso. */
export function sql() {
  if (!client) client = neon(connectionString());
  return client;
}

/** ¿Está configurada la base? Sirve para degradar la UI sin romper. */
export function hasDatabase(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

/* -------------------------------------------------------------------------- */
/*  Tipos                                                                      */
/* -------------------------------------------------------------------------- */

export type ProgramType =
  | "stamps"
  | "points"
  | "discount"
  | "cashback"
  | "membership"
  | "giftcard";

export interface Business {
  id: string;
  slug: string;
  name: string;
  phone: string | null;
  logo_url: string | null;
  hero_url: string | null;
  brand_color: string;
  text_color: string;
  address: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  status: "trial" | "active" | "paused" | "churned";
  plan: "free" | "mensual" | "anual";
  panel_token: string;
  /** Suscripción de Mercado Pago. Null mientras el comercio no haya pagado. */
  mp_status: "pending" | "authorized" | "paused" | "cancelled" | null;
  paid_until: string | null;
  /**
   * Sube en cada cambio de foto, incluido el borrado. NO sirve para saber si
   * hay foto: después de borrarla sigue subiendo, para que la próxima que se
   * suba tenga una dirección nueva y no le gane el caché de Google.
   */
  hero_version: number;
  /** Null cuando no hay foto. Este es el campo que dice si hay. */
  hero_mime: string | null;
  logo_version: number;
  /** Null cuando no hay logo. Este es el campo que dice si hay. */
  logo_mime: string | null;
  /** Qué va detrás del logo en el círculo de Google. */
  logo_fondo: "auto" | "claro" | "oscuro";
  /** Si el WhatsApp se muestra en la tarjeta de los clientes. */
  phone_public: boolean;

  /* --- Entrar al panel --------------------------------------------------- */

  /** El mail con el que entra al panel. Es el usuario. */
  email: string | null;
  /**
   * Null mientras el comercio no haya creado su acceso. Mientras esté en null,
   * el link con el token sigue alcanzando para entrar: es lo que permite
   * migrar a los comercios que ya andaban sin dejarlos afuera de un día para
   * el otro.
   */
  password_hash: string | null;
  password_set_at: string | null;
  login_fallidos: number;
  login_bloqueado_hasta: string | null;
}

export interface Tier {
  name: string;
  threshold: number;
  value: number;
}

export interface Program {
  id: string;
  business_id: string;
  type: ProgramType;
  name: string;
  description: string | null;
  active: boolean;
  stamps_required: number | null;
  reward_text: string | null;
  points_per_unit: number | null;
  /** Cuántos puntos cuesta el premio, en programas de puntos. */
  points_required: number | null;
  tiers: Tier[] | null;
  monthly_price_ars: number | null;
  monthly_quota: number | null;
  initial_balance: number | null;
  min_minutes_between_scans: number;
  max_stamps_per_day: number;
  google_class_id: string | null;
  stamp_icon: StampIcon;
}

export interface Customer {
  id: string;
  business_id: string;
  name: string;
  phone: string | null;
  email: string | null;
  birthday: string | null;
}

export interface Card {
  id: string;
  program_id: string;
  customer_id: string;
  serial: string;
  auth_token: string;
  stamps: number;
  points: number;
  balance: number;
  tier: string | null;
  redeemed_count: number;
  google_object_id: string | null;
  platform: "google" | "apple" | null;
  pass_updated_at: string;
  /** Frase del último movimiento. Es lo que lee el cliente en la notificación. */
  last_message: string | null;
  last_visit_at: string | null;
  visits: number;
  total_spent: number;
  status: "active" | "blocked" | "expired";
}

/** Una tarjeta con todo lo necesario para renderizar el pase. */
export interface CardContext {
  card: Card;
  program: Program;
  customer: Customer;
  business: Business;
}

/* -------------------------------------------------------------------------- */
/*  Comercios                                                                  */
/* -------------------------------------------------------------------------- */

export async function getBusinessBySlug(slug: string): Promise<Business | null> {
  const rows = (await sql()`
    select * from businesses where slug = ${slug} limit 1
  `) as Business[];
  return rows[0] ?? null;
}

export async function getBusinessByPanelToken(token: string): Promise<Business | null> {
  const rows = (await sql()`
    select * from businesses where panel_token = ${token} limit 1
  `) as Business[];
  return rows[0] ?? null;
}

/* -------------------------------------------------------------------------- */
/*  Programas                                                                  */
/* -------------------------------------------------------------------------- */

export async function getActiveProgram(
  businessId: string,
  programId?: string
): Promise<Program | null> {
  const rows = (await sql()`
    select * from programs
     where business_id = ${businessId}
       and active
       and (${programId ?? null}::uuid is null or id = ${programId ?? null}::uuid)
     order by created_at
     limit 1
  `) as Program[];
  return rows[0] ?? null;
}

export async function setProgramGoogleClass(
  programId: string,
  classId: string
): Promise<void> {
  await sql()`
    update programs
       set google_class_id = ${classId},
           google_class_synced_at = now()
     where id = ${programId}
  `;
}

/* -------------------------------------------------------------------------- */
/*  Tarjetas                                                                   */
/* -------------------------------------------------------------------------- */

/** Carga una tarjeta con su programa, cliente y comercio, en una sola consulta. */
export async function loadCardContext(serial: string): Promise<CardContext | null> {
  const rows = (await sql()`
    select
      to_jsonb(c) as card,
      to_jsonb(p) as program,
      to_jsonb(cu) as customer,
      to_jsonb(b) as business
    from cards c
    join programs   p  on p.id  = c.program_id
    join customers  cu on cu.id = c.customer_id
    join businesses b  on b.id  = p.business_id
    where c.serial = ${serial}
    limit 1
  `) as Array<{
    card: Card;
    program: Program;
    customer: Customer;
    business: Business;
  }>;

  const row = rows[0];
  if (!row) return null;

  // Postgres devuelve numeric como string para no perder precisión.
  return {
    card: normalizeCard(row.card),
    program: row.program,
    customer: row.customer,
    business: row.business,
  };
}

/** numeric y bigint llegan como texto; los pasamos a número una sola vez. */
function normalizeCard(c: Card): Card {
  return {
    ...c,
    points: Number(c.points),
    balance: Number(c.balance),
    total_spent: Number(c.total_spent),
    stamps: Number(c.stamps),
    visits: Number(c.visits),
    redeemed_count: Number(c.redeemed_count),
  };
}

export async function getCardAuth(
  serial: string
): Promise<{ id: string; auth_token: string } | null> {
  const rows = (await sql()`
    select id, auth_token from cards where serial = ${serial} limit 1
  `) as Array<{ id: string; auth_token: string }>;
  return rows[0] ?? null;
}

export async function findCard(
  programId: string,
  customerId: string
): Promise<{ serial: string } | null> {
  const rows = (await sql()`
    select serial from cards
     where program_id = ${programId} and customer_id = ${customerId}
     limit 1
  `) as Array<{ serial: string }>;
  return rows[0] ?? null;
}

export async function createCard(input: {
  programId: string;
  customerId: string;
  serial: string;
  authToken: string;
  initialBalance?: number;
}): Promise<string> {
  const rows = (await sql()`
    insert into cards (program_id, customer_id, serial, auth_token, balance)
    values (${input.programId}, ${input.customerId}, ${input.serial},
            ${input.authToken}, ${input.initialBalance ?? 0})
    returning id
  `) as Array<{ id: string }>;
  return rows[0].id;
}

export interface CardStateUpdate {
  stamps: number;
  points: number;
  balance: number;
  tier: string | null;
  redeemed_count: number;
  visits: number;
  total_spent: number;
  /**
   * La frase que va a leer el cliente en la notificación.
   *
   * Se guarda acá porque el pase de Apple se arma después, cuando el iPhone
   * viene a buscarlo, y para entonces ya no hay forma de saber qué pasó.
   */
  message: string;
}

/**
 * Guarda el estado nuevo de una tarjeta, pero sólo si nadie la tocó en el medio.
 *
 * El estado que se escribe se calculó a partir de una lectura anterior. Si dos
 * escaneos entran a la vez —el empleado apura dos clientes, o la cámara dispara
 * dos veces el mismo QR— los dos leen 5 sellos, los dos calculan 6, y el
 * segundo pisa al primero: el cliente hizo dos compras y le quedó un sello. Y
 * el historial de movimientos, que tiene las dos filas, deja de cuadrar contra
 * el saldo de la tarjeta.
 *
 * La condición `visits = esperado` es la comparación: si otra escritura entró
 * primero, `visits` ya avanzó, la actualización no toca ninguna fila y devuelve
 * false. Quien llama reintenta con datos frescos. Es lo que se puede hacer con
 * el driver HTTP de Neon, que no sostiene una transacción abierta entre una
 * lectura y su escritura.
 */
export async function updateCardState(
  cardId: string,
  s: CardStateUpdate,
  visitasEsperadas?: number
): Promise<boolean> {
  const filas = (await sql()`
    update cards set
      stamps          = ${s.stamps},
      points          = ${s.points},
      balance         = ${s.balance},
      tier            = ${s.tier},
      redeemed_count  = ${s.redeemed_count},
      visits          = ${s.visits},
      total_spent     = ${s.total_spent},
      last_message    = ${s.message},
      last_visit_at   = now(),
      pass_updated_at = now()
    where id = ${cardId}
      and (${visitasEsperadas ?? null}::int is null or visits = ${visitasEsperadas ?? null}::int)
    returning id
  `) as unknown[];

  return filas.length > 0;
}

/**
 * Escribe la frase de una campaña en la tarjeta y marca el pase como cambiado.
 *
 * Sin esto las campañas no se ven en iPhone: el push despierta al teléfono,
 * que viene a buscar el pase, encuentra todos los campos iguales y no muestra
 * nada. Lo que dispara el aviso es el cambio de valor, no el push.
 */
export async function setCardMessage(
  serial: string,
  message: string
): Promise<void> {
  await sql()`
    update cards
       set last_message = ${message},
           pass_updated_at = now()
     where serial = ${serial}
  `;
}

export async function setGoogleObjectId(
  cardId: string,
  objectId: string
): Promise<void> {
  await sql()`
    update cards set google_object_id = ${objectId} where id = ${cardId}
  `;
}

/* -------------------------------------------------------------------------- */
/*  Clientes                                                                   */
/* -------------------------------------------------------------------------- */

export async function findCustomerByPhone(
  businessId: string,
  phone: string
): Promise<{ id: string } | null> {
  const rows = (await sql()`
    select id from customers
     where business_id = ${businessId} and phone = ${phone}
     limit 1
  `) as Array<{ id: string }>;
  return rows[0] ?? null;
}

export async function createCustomer(input: {
  businessId: string;
  name: string;
  phone: string;
  birthday?: string | null;
  consentIp?: string | null;
  consentText: string;
  source?: string;
}): Promise<string> {
  const rows = (await sql()`
    insert into customers
      (business_id, name, phone, birthday, consent_ip, consent_text, source)
    values
      (${input.businessId}, ${input.name}, ${input.phone},
       ${input.birthday || null}, ${input.consentIp || null}::inet,
       ${input.consentText}, ${input.source ?? "qr"})
    returning id
  `) as Array<{ id: string }>;
  return rows[0].id;
}

/* -------------------------------------------------------------------------- */
/*  Empleados                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * Cuántas tarjetas activas tiene un comercio, contando todos sus programas.
 *
 * Es lo que se compara contra el tope del plan gratis. Se cuentan TARJETAS y
 * no clientes porque es lo que el comercio ve en su panel: si la portada
 * promete diez clientes y el panel dice once, el número que gana la discusión
 * es el del panel.
 */
export async function countActiveCards(businessId: string): Promise<number> {
  const rows = (await sql()`
    select count(*)::int as n
      from cards c
      join programs p on p.id = c.program_id
     where p.business_id = ${businessId} and c.status = 'active'
  `) as Array<{ n: number }>;
  return rows[0]?.n ?? 0;
}

/**
 * Consumos del abono en el mes calendario en curso.
 *
 * `cards.redeemed_count` no sirve para esto: es acumulado de toda la vida de la
 * tarjeta y nadie lo reinicia nunca. Un abono de cuatro cortes por mes se
 * agotaba para siempre en el cuarto corte, en vez de renovarse el día uno.
 * Se cuenta contra los movimientos, que sí tienen fecha.
 */
export async function countConsumosDelMes(cardId: string): Promise<number> {
  const rows = (await sql()`
    select count(*)::int as n from transactions
     where card_id = ${cardId}
       and kind in ('stamp','points')
       and created_at >= date_trunc('month', now() at time zone 'America/Argentina/Buenos_Aires')
                           at time zone 'America/Argentina/Buenos_Aires'
  `) as Array<{ n: number }>;
  return rows[0]?.n ?? 0;
}

/**
 * El mismo conteo, pero devolviendo null cuando el programa no es de abono.
 *
 * Existe para que las cuatro pantallas que dibujan la cara del pase pidan el
 * dato de una linea y sin repetir el `if`, y para que ninguna pague una
 * consulta de mas en los otros cinco tipos de programa.
 */
export async function usadosDelMes(
  program: Pick<Program, "type" | "monthly_quota">,
  cardId: string
): Promise<number | null> {
  if (program.type !== "membership" || !program.monthly_quota) return null;
  return countConsumosDelMes(cardId);
}

/**
 * Los códigos de las tarjetas activas de un programa.
 *
 * Con tope, y el tope no es una optimización: refrescar en la billetera es una
 * llamada por tarjeta contra un límite de veinte por segundo, así que un
 * comercio con trescientos clientes tardaría quince segundos y se comería el
 * tiempo de la función. Las que no entran se ponen al día solas en la próxima
 * venta.
 */
export async function cardsDelPrograma(programId: string, limite: number): Promise<string[]> {
  const filas = (await sql()`
    select serial from cards
     where program_id = ${programId} and status = 'active'
     order by last_visit_at desc nulls last
     limit ${limite}
  `) as Array<{ serial: string }>;
  return filas.map((f) => f.serial);
}

/**
 * Las fechas en que se ganó cada sello, de la más vieja a la más nueva.
 *
 * Van escritas debajo de cada sello en la tarjeta. Es el detalle que hace que
 * se vea usada de verdad y no dibujada: una grilla de círculos idénticos es un
 * ícono, la misma grilla con "14/8", "21/8", "2/9" abajo es el registro de que
 * alguien volvió tres veces.
 */
export async function stampDates(cardId: string, limit: number): Promise<Date[]> {
  const rows = (await sql()`
    select created_at from transactions
     where card_id = ${cardId} and kind = 'stamp'
     order by created_at desc
     limit ${limit}
  `) as Array<{ created_at: string }>;
  return rows.map((r) => new Date(r.created_at)).reverse();
}

/**
 * Si el comercio tiene gente cargada, el PIN deja de ser opcional.
 *
 * El dato de quién sumó cada sello se venía guardando desde el principio, pero
 * como el PIN se podía saltear, la columna quedaba vacía justo en los comercios
 * con empleados, que son los únicos a los que les importa el control. Se
 * escribe una vez por aparato y queda en el teléfono de quien atiende.
 */
export async function businessRequiresPin(businessId: string): Promise<boolean> {
  const rows = (await sql()`
    select 1 from staff
     where business_id = ${businessId} and active and pin is not null
     limit 1
  `) as unknown[];
  return rows.length > 0;
}

export async function findStaffByPin(
  businessId: string,
  pin: string
): Promise<{ id: string; name: string } | null> {
  const rows = (await sql()`
    select id, name from staff
     where business_id = ${businessId} and pin = ${pin} and active
     limit 1
  `) as Array<{ id: string; name: string }>;
  return rows[0] ?? null;
}

/* -------------------------------------------------------------------------- */
/*  Movimientos                                                                */
/* -------------------------------------------------------------------------- */

/**
 * Sellos dados hoy a una tarjeta, en el día argentino.
 *
 * Dos cosas que estaban mal y las dos vaciaban el antifraude:
 *
 * 1. El día se cortaba en UTC. La base corre en UTC, así que "hoy" empezaba a
 *    las 21:00 hora argentina: un cliente sellado a las 22 y otra vez a las 23
 *    figuraba con un sello cada día. El tope de dos por día no frenaba a nadie
 *    en el horario de más movimiento de una cafetería.
 * 2. Contaba filas y no sellos. Con `stamps: 5` en el cuerpo del escaneo, una
 *    sola fila sumaba cinco sellos y el tope veía uno.
 */
export async function countStampsToday(cardId: string): Promise<number> {
  const rows = (await sql()`
    select coalesce(sum(delta_stamps), 0)::int as n
      from transactions
     where card_id = ${cardId}
       and kind = 'stamp'
       and created_at >= date_trunc('day', now() at time zone 'America/Argentina/Buenos_Aires')
                           at time zone 'America/Argentina/Buenos_Aires'
  `) as Array<{ n: number }>;
  return rows[0]?.n ?? 0;
}

export async function insertTransaction(input: {
  cardId: string;
  businessId: string;
  staffId?: string | null;
  kind: string;
  deltaStamps?: number;
  deltaPoints?: number;
  deltaBalance?: number;
  amountArs?: number | null;
  note?: string | null;
  /** El número con que el escáner mandó esta venta. Ver `operacionRegistrada`. */
  operacion?: string | null;
}): Promise<void> {
  await sql()`
    insert into transactions
      (card_id, business_id, staff_id, kind,
       delta_stamps, delta_points, delta_balance, amount_ars, note, operacion)
    values
      (${input.cardId}, ${input.businessId}, ${input.staffId ?? null}, ${input.kind},
       ${input.deltaStamps ?? 0}, ${input.deltaPoints ?? 0}, ${input.deltaBalance ?? 0},
       ${input.amountArs ?? null}, ${input.note ?? null}, ${input.operacion ?? null})
  `;
}

/**
 * Si esta venta ya se registró.
 *
 * El escáner le pone un número a cada intento de venta y manda EL MISMO si
 * reintenta. Cuando la conexión se corta después de que el servidor guardó la
 * venta pero antes de que la respuesta llegue al teléfono, el empleado ve "Sin
 * conexión" y aprieta de nuevo: sin esto, la misma compra se cobraba dos
 * veces. En sellos lo frenaba el mínimo entre sellos; en gift card era plata.
 */
export async function operacionRegistrada(
  cardId: string,
  operacion: string
): Promise<{ kind: string; amount_ars: number | null; created_at: string } | null> {
  const filas = (await sql()`
    select kind, amount_ars::float8 as amount_ars, created_at
      from transactions
     where card_id = ${cardId} and operacion = ${operacion}
     limit 1
  `) as Array<{ kind: string; amount_ars: number | null; created_at: string }>;
  return filas[0] ?? null;
}

/* -------------------------------------------------------------------------- */
/*  Apple Wallet · dispositivos registrados                                    */
/* -------------------------------------------------------------------------- */

export async function registerDevice(input: {
  deviceId: string;
  pushToken: string;
  passTypeId: string;
  serial: string;
}): Promise<"created" | "updated"> {
  const rows = (await sql()`
    insert into apple_registrations
      (device_library_identifier, push_token, pass_type_identifier, serial)
    values
      (${input.deviceId}, ${input.pushToken}, ${input.passTypeId}, ${input.serial})
    on conflict (device_library_identifier, serial)
    do update set push_token = excluded.push_token
    returning (xmax = 0) as inserted
  `) as Array<{ inserted: boolean }>;
  return rows[0]?.inserted ? "created" : "updated";
}

export async function unregisterDevice(
  deviceId: string,
  serial: string
): Promise<void> {
  await sql()`
    delete from apple_registrations
     where device_library_identifier = ${deviceId} and serial = ${serial}
  `;
}

/** Seriales de este dispositivo que cambiaron desde una marca de tiempo. */
export async function updatedSerialsForDevice(
  deviceId: string,
  passTypeId: string,
  since: Date | null
): Promise<{ serials: string[]; lastUpdated: Date | null }> {
  const rows = (await sql()`
    select c.serial, c.pass_updated_at
      from apple_registrations r
      join cards c on c.serial = r.serial
     where r.device_library_identifier = ${deviceId}
       and r.pass_type_identifier = ${passTypeId}
       and (${since ? since.toISOString() : null}::timestamptz is null
            or c.pass_updated_at > ${since ? since.toISOString() : null}::timestamptz)
  `) as Array<{ serial: string; pass_updated_at: string }>;

  if (rows.length === 0) return { serials: [], lastUpdated: null };

  const latest = rows.reduce(
    (max, r) => Math.max(max, new Date(r.pass_updated_at).getTime()),
    0
  );

  return { serials: rows.map((r) => r.serial), lastUpdated: new Date(latest) };
}

export async function pushTokensFor(serial: string): Promise<string[]> {
  const rows = (await sql()`
    select push_token from apple_registrations where serial = ${serial}
  `) as Array<{ push_token: string }>;
  return rows.map((r) => r.push_token);
}

/**
 * Los tokens de TODOS los iPhone que tienen una tarjeta de este programa.
 *
 * Un solo viaje a la base y sin repetidos: un mismo teléfono con dos tarjetas
 * del local (pasa: la del dueño y la de prueba) recibe un solo push.
 */
export async function pushTokensDelPrograma(programId: string): Promise<string[]> {
  const rows = (await sql()`
    select distinct r.push_token
      from apple_registrations r
      join cards c on c.serial = r.serial
     where c.program_id = ${programId}
       and c.status = 'active'
  `) as Array<{ push_token: string }>;
  return rows.map((r) => r.push_token);
}

/**
 * Marca todos los pases de un programa como cambiados.
 *
 * Es lo que hace que un iPhone vea un cambio del comercio. El push de Apple no
 * lleva datos: despierta al teléfono, que viene a preguntar "¿qué cambió desde
 * la última vez?", y la respuesta sale de `pass_updated_at`. Si esa fecha no
 * se mueve, el teléfono se despierta, no encuentra nada nuevo y se vuelve a
 * dormir con el premio viejo en la pantalla.
 */
export async function marcarPasesCambiados(programId: string): Promise<number> {
  const filas = (await sql()`
    update cards
       set pass_updated_at = now()
     where program_id = ${programId}
       and status = 'active'
    returning id
  `) as unknown[];
  return filas.length;
}

export async function deletePushTokens(tokens: string[]): Promise<void> {
  if (tokens.length === 0) return;
  await sql()`
    delete from apple_registrations where push_token = any(${tokens})
  `;
}

/* -------------------------------------------------------------------------- */
/*  Notificaciones                                                             */
/* -------------------------------------------------------------------------- */

export async function countRecentNotifications(cardId: string): Promise<number> {
  const rows = (await sql()`
    select count(*)::int as n
      from notifications
     where card_id = ${cardId}
       and status = 'sent'
       and created_at >= now() - interval '24 hours'
  `) as Array<{ n: number }>;
  return rows[0]?.n ?? 0;
}

export async function queueNotification(input: {
  cardId: string;
  campaignId?: string | null;
  message: string;
}): Promise<string> {
  const rows = (await sql()`
    insert into notifications (card_id, campaign_id, message, status)
    values (${input.cardId}, ${input.campaignId ?? null}, ${input.message}, 'queued')
    returning id
  `) as Array<{ id: string }>;
  return rows[0].id;
}

export async function markNotification(
  id: string,
  status: "sent" | "failed",
  error?: string
): Promise<void> {
  await sql()`
    update notifications
       set status = ${status},
           error = ${error ?? null},
           sent_at = case when ${status} = 'sent' then now() else sent_at end
     where id = ${id}
  `;
}

/* -------------------------------------------------------------------------- */
/*  Planes vencidos                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Baja a 'free' los comercios que dejaron de pagar y ya se les venció lo pago.
 *
 * Sin esto, el plan sube y no baja nunca: el que cancela la suscripción queda
 * con `plan = 'mensual'` para siempre y sigue sin tope de tarjetas. La otra
 * mitad de lo mismo está en el webhook, que a propósito NO baja el plan al
 * recibir la cancelación: el comercio ya pagó hasta `paid_until` y cortarle el
 * servicio ese día sería quedarse con plata ajena. Lo baja acá, al día
 * siguiente del vencimiento.
 *
 * Se le da un día de gracia sobre `paid_until` porque el cobro de Mercado Pago
 * y su webhook no son instantáneos: cortar en el minuto exacto dejaría afuera a
 * alguien cuyo pago está entrando.
 *
 * Lo llama el cron diario. Devuelve a quiénes bajó, para que quede en el log.
 */
export async function bajarPlanesVencidos(): Promise<string[]> {
  const filas = (await sql()`
    update businesses
       set plan = 'free', mp_plan_elegido = null
     where plan <> 'free'
       and mp_status is distinct from 'authorized'
       and paid_until is not null
       and paid_until < now() - interval '1 day'
    returning name
  `) as Array<{ name: string }>;

  return filas.map((f) => f.name);
}
