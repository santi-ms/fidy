/**
 * Consultas del panel del comercio.
 *
 * Separadas del resto porque son de lectura y agregación, no del circuito de
 * emisión. Todo lo que el panel necesita sale de tres consultas: la lista de
 * tarjetas con su cliente, los contadores del período, y nada más. Con un
 * comercio chico eso entra holgado en memoria y evita seis viajes a la base.
 */

import { sql } from "./db";

export interface PanelCard {
  serial: string;
  name: string;
  phone: string | null;
  stamps: number;
  points: number;
  /** Saldo de cashback o de gift card. El panel no lo mostraba en ningún lado. */
  balance: number;
  tier: string | null;
  redeemed_count: number;
  visits: number;
  total_spent: number;
  last_visit_at: string | null;
  created_at: string;
  days_since_visit: number | null;
}

export interface PanelCounters {
  scans30: number;
  scans7: number;
  rewards: number;
  enrolled30: number;
}

/**
 * Cuántos consumos usó cada tarjeta ESTE MES, para los programas de abono.
 *
 * `cards.redeemed_count` no sirve: es el acumulado de toda la vida y nadie lo
 * reinicia. El panel lo mostraba en la columna "Consumos" contra un cupo que es
 * mensual, así que un abono de cuatro cortes aparecía agotado para siempre a
 * partir del cuarto corte. La cara del pase ya se había arreglado; el panel no.
 *
 * Va en una sola consulta y no llamando a `countConsumosDelMes` por fila: son
 * trescientas tarjetas y serían trescientos viajes a la base para dibujar una
 * columna.
 */
export async function consumosDelMes(programId: string): Promise<Map<string, number>> {
  const rows = (await sql()`
    select c.serial, count(t.id)::int as n
      from cards c
      left join transactions t
        on t.card_id = c.id
       and t.kind in ('stamp','points')
       and t.created_at >= date_trunc('month', now() at time zone 'America/Argentina/Buenos_Aires')
                             at time zone 'America/Argentina/Buenos_Aires'
     where c.program_id = ${programId}
     group by c.serial
  `) as Array<{ serial: string; n: number }>;

  return new Map(rows.map((r) => [r.serial, r.n]));
}

export async function panelCards(programId: string): Promise<PanelCard[]> {
  const rows = (await sql()`
    select
      c.serial,
      cu.name,
      cu.phone,
      c.stamps::int          as stamps,
      c.points::float8       as points,
      c.balance::float8      as balance,
      c.tier                 as tier,
      c.redeemed_count::int  as redeemed_count,
      c.visits::int          as visits,
      c.total_spent::float8  as total_spent,
      c.last_visit_at,
      c.created_at,
      case when c.last_visit_at is null then null
           else (now()::date - c.last_visit_at::date)::int
      end as days_since_visit
    from cards c
    join customers cu on cu.id = c.customer_id
    where c.program_id = ${programId}
      and c.status = 'active'
    order by c.last_visit_at desc nulls last
    limit 1000
  `) as PanelCard[];
  return rows;
}

export async function panelCounters(businessId: string): Promise<PanelCounters> {
  const rows = (await sql()`
    select
      count(*) filter (
        where kind in ('stamp','points','spend') and created_at >= now() - interval '30 days'
      )::int as scans30,
      count(*) filter (
        where kind in ('stamp','points','spend') and created_at >= now() - interval '7 days'
      )::int as scans7,
      count(*) filter (where kind = 'redeem')::int as rewards,
      count(*) filter (
        where kind = 'enroll' and created_at >= now() - interval '30 days'
      )::int as enrolled30
    from transactions
    where business_id = ${businessId}
  `) as PanelCounters[];

  return rows[0] ?? { scans30: 0, scans7: 0, rewards: 0, enrolled30: 0 };
}

export interface PanelMovement {
  created_at: string;
  cliente: string;
  kind: string;
  delta_stamps: number;
  empleado: string;
  amount_ars: number | null;
  /** Para poder deshacer la carga desde la fila. */
  serial: string;
  /**
   * Si esta fila es lo último que le pasó a esa tarjeta. Sólo esas se pueden
   * deshacer, y mostrar el botón en las demás sería ofrecer algo que el
   * servidor va a rechazar.
   */
  es_ultimo: boolean;
}

/**
 * Los últimos movimientos, con el nombre de quien los cargó.
 *
 * Es la respuesta a la objeción número uno de cualquier comercio con
 * empleados: "¿y si se sellan la tarjeta ellos mismos?". El dato ya se venía
 * guardando en `transactions.staff_id` desde el principio, pero no había
 * ninguna pantalla que lo mostrara, así que la promesa no tenía respaldo.
 */
export async function panelMovements(businessId: string): Promise<PanelMovement[]> {
  return (await sql()`
    select t.created_at,
           cu.name                            as cliente,
           t.kind,
           t.delta_stamps::int                as delta_stamps,
           coalesce(s.name, 'Sin identificar') as empleado,
           t.amount_ars::float8               as amount_ars,
           c.serial                           as serial,
           -- Si no hay ningún movimiento más nuevo de esa misma tarjeta,
           -- entonces ésta es la carga que se puede deshacer.
           not exists (
             select 1 from transactions t2
              where t2.card_id = t.card_id
                and (t2.created_at, t2.id) > (t.created_at, t.id)
           )                                  as es_ultimo
      from transactions t
      join cards     c  on c.id  = t.card_id
      join customers cu on cu.id = c.customer_id
      left join staff s on s.id  = t.staff_id
     where t.business_id = ${businessId}
     order by t.created_at desc
     limit 12
  `) as PanelMovement[];
}

/**
 * Premios entregados: se cuentan desde `redeemed_count` de las tarjetas y no
 * desde los movimientos, porque completar una tarjeta de sellos no genera un
 * movimiento propio: ocurre dentro del mismo sellado que la completa.
 */
export async function rewardsGiven(programId: string): Promise<number> {
  const rows = (await sql()`
    select coalesce(sum(redeemed_count), 0)::int as n
      from cards where program_id = ${programId}
  `) as Array<{ n: number }>;
  return rows[0]?.n ?? 0;
}

export interface FilaExport {
  nombre: string;
  telefono: string | null;
  cumpleanos: string | null;
  serial: string;
  sellos: number;
  puntos: number;
  saldo: number;
  nivel: string | null;
  premios: number;
  visitas: number;
  gastado: number;
  alta: string;
  ultima_visita: string | null;
}

/**
 * Todo lo que el comercio se lleva si se va.
 *
 * La portada promete esto en cinco lugares distintos —"los datos son tuyos",
 * "te los llevás en una planilla el mismo día"— así que tiene que existir y
 * tiene que traer TODO, no un recorte. Sin límite a propósito: son los datos
 * del comercio, no una vista paginada.
 */
export async function exportarClientes(businessId: string): Promise<FilaExport[]> {
  return (await sql()`
    select
      cu.name                  as nombre,
      cu.phone                 as telefono,
      cu.birthday::text        as cumpleanos,
      c.serial                 as serial,
      c.stamps::int            as sellos,
      c.points::float8         as puntos,
      c.balance::float8        as saldo,
      c.tier                   as nivel,
      c.redeemed_count::int    as premios,
      c.visits::int            as visitas,
      c.total_spent::float8    as gastado,
      c.created_at::text       as alta,
      c.last_visit_at::text    as ultima_visita
    from cards c
    join programs  p  on p.id  = c.program_id
    join customers cu on cu.id = c.customer_id
    where p.business_id = ${businessId}
    order by c.created_at
  `) as FilaExport[];
}

/**
 * Cuántas tarjetas hay en cada cantidad de sellos.
 *
 * Es lo que permite decirle al comercio, ANTES de que toque nada, a cuántos
 * clientes les cambia la vida si mueve el número. Sin esto, cambiar de 10 a 5
 * es un formulario; con esto es una decisión informada: "23 clientes ya tienen
 * 5 o más y les vas a deber un premio en el momento".
 *
 * Va agrupado y no como lista de tarjetas porque con eso alcanza para todas las
 * cuentas y son diez filas en vez de trescientas.
 */
export async function repartoDeSellos(
  programId: string
): Promise<Array<{ sellos: number; tarjetas: number }>> {
  return (await sql()`
    select c.stamps::int as sellos, count(*)::int as tarjetas
      from cards c
     where c.program_id = ${programId} and c.status = 'active'
     group by c.stamps
     order by c.stamps
  `) as Array<{ sellos: number; tarjetas: number }>;
}

/* -------------------------------------------------------------------------- */
/*  El PIN del mostrador                                                       */
/* -------------------------------------------------------------------------- */

export interface PersonaDelMostrador {
  id: string;
  name: string;
  pin: string | null;
  active: boolean;
}

/**
 * Quiénes pueden cargar sellos y con qué PIN.
 *
 * El PIN está guardado en texto plano, y eso es a propósito: no es una
 * contraseña, es un número de cuatro dígitos que se comparte entre los que
 * atienden y que el dueño tiene que poder leer y dictar por teléfono. Tratarlo
 * como secreto lo volvería irrecuperable sin volverlo seguro, porque cuatro
 * dígitos se adivinan igual.
 *
 * Lo que sí importa es que no se pierda. Hasta ahora se mostraba una sola vez,
 * al dar de alta el comercio, y en ningún otro lado: si el cajero lo olvidaba,
 * el mostrador quedaba sin poder cargar nada hasta que alguien lo sacara de la
 * base a mano.
 */
export async function gentDelMostrador(businessId: string): Promise<PersonaDelMostrador[]> {
  return (await sql()`
    select id, name, pin, active
      from staff
     where business_id = ${businessId}
     order by active desc, created_at
  `) as PersonaDelMostrador[];
}

/**
 * Le cambia el PIN a alguien del mostrador.
 *
 * Devuelve false si ese PIN ya lo tiene otra persona del mismo local. No es un
 * capricho: el escáner busca por local y PIN, así que dos iguales harían que
 * las ventas se le atribuyan siempre al mismo, y el dueño perdería lo único que
 * le dice quién cargó qué.
 */
export async function cambiarPin(
  businessId: string,
  staffId: string,
  pin: string,
): Promise<boolean> {
  const cambiadas = (await sql()`
    update staff
       set pin = ${pin}
     where id = ${staffId}
       and business_id = ${businessId}
       and not exists (
         select 1 from staff otro
          where otro.business_id = ${businessId}
            and otro.id <> ${staffId}
            and otro.pin = ${pin}
            and otro.active
       )
    returning id
  `) as unknown[];
  return cambiadas.length > 0;
}

/* -------------------------------------------------------------------------- */
/*  El historial de un cliente                                                 */
/* -------------------------------------------------------------------------- */

export interface MovimientoDeCliente {
  created_at: string;
  kind: string;
  delta_stamps: number | null;
  delta_points: number | null;
  delta_balance: number | null;
  amount_ars: number | null;
  note: string | null;
  empleado: string;
}

export interface HistorialDeCliente {
  nombre: string;
  telefono: string | null;
  cumpleanos: string | null;
  alta: string;
  serial: string;
  estado: string;
  sellos: number;
  puntos: number;
  saldo: number;
  nivel: string | null;
  visitas: number;
  gastado: number;
  premios: number;
  ultima_visita: string | null;
  movimientos: MovimientoDeCliente[];
}

/**
 * Todo lo que le pasó a un cliente en este comercio.
 *
 * Existe para una conversación concreta que pasa en el mostrador: "yo tenía
 * nueve sellos". Hasta ahora el panel podía listar clientes y mostrar los
 * últimos movimientos de todo el local, pero no había forma de abrir a una
 * persona y ver qué hizo, así que esa discusión se resolvía a favor de quien
 * hablaba más fuerte.
 *
 * Se busca por `serial`, que es el identificador público de la tarjeta y el que
 * ya viaja en las direcciones del cliente. Se filtra además por comercio: el
 * serial no es adivinable, pero eso no es una autorización, y sin ese filtro el
 * panel de un comercio podría leer la tarjeta de otro.
 */
export async function historialDelCliente(
  businessId: string,
  serial: string,
): Promise<HistorialDeCliente | null> {
  const filas = (await sql()`
    select
      cu.name                as nombre,
      cu.phone               as telefono,
      cu.birthday::text      as cumpleanos,
      cu.created_at::text    as alta,
      c.serial               as serial,
      c.status               as estado,
      c.stamps::int          as sellos,
      c.points::float8       as puntos,
      c.balance::float8      as saldo,
      c.tier                 as nivel,
      c.visits::int          as visitas,
      c.total_spent::float8  as gastado,
      c.redeemed_count::int  as premios,
      c.last_visit_at::text  as ultima_visita
      from cards c
      join customers cu on cu.id = c.customer_id
      join programs  p  on p.id  = c.program_id
     where c.serial = ${serial}
       and p.business_id = ${businessId}
     limit 1
  `) as Array<Omit<HistorialDeCliente, "movimientos">>;

  const cliente = filas[0];
  if (!cliente) return null;

  // Cien alcanza de sobra: una tarjeta de sellos se completa en diez, y a los
  // cien movimientos ya nadie está buscando una carga puntual. El tope está
  // para que un cliente de años no traiga miles de filas al mostrador.
  const movimientos = (await sql()`
    select t.created_at::text            as created_at,
           t.kind                        as kind,
           t.delta_stamps::int           as delta_stamps,
           t.delta_points::float8        as delta_points,
           t.delta_balance::float8       as delta_balance,
           t.amount_ars::float8          as amount_ars,
           t.note                        as note,
           coalesce(s.name, 'Sin identificar') as empleado
      from transactions t
      join cards c on c.id = t.card_id
      left join staff s on s.id = t.staff_id
     where c.serial = ${serial}
       and t.business_id = ${businessId}
     order by t.created_at desc
     limit 100
  `) as MovimientoDeCliente[];

  return { ...cliente, movimientos };
}
