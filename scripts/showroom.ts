/**
 * Comercio de exhibición, sólo para las capturas de la portada.
 *
 *   npx tsx --env-file=.env.local scripts/showroom.ts --crear
 *   npx tsx --env-file=.env.local scripts/showroom.ts --borrar
 *
 * El panel del comercio de prueba muestra 7 clientes y 2 premios. Poner eso en
 * la portada es contarle al comerciante que el producto no lo usa nadie. Esto
 * arma un café con volumen creíble para que las capturas muestren un negocio
 * andando, y después se borra: no queda basura en la base.
 *
 * Los datos son inventados y el comercio se elimina apenas se sacan las
 * capturas, así que no hay ninguna persona real acá adentro.
 */

import "./_env";
import { neon } from "@neondatabase/serverless";
import { hasGoogleWallet } from "../src/lib/env";
import * as google from "../src/lib/google-wallet";
import { loadCardContext } from "../src/lib/db";
import { provisionGoogle } from "../src/lib/sync-card";

const SLUG = "cafe-rivadavia";
const CLIENTES = 318;

/* -------------------------------------------------------------------------- */
/*  Azar reproducible                                                          */
/* -------------------------------------------------------------------------- */

/** Mulberry32: la misma semilla da siempre las mismas capturas. */
function rng(seed: number) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = rng(20260904);
const pick = <T,>(xs: T[]): T => xs[Math.floor(rand() * xs.length)];
const entre = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));

const NOMBRES = [
  "Martina", "Tomás", "Sofía", "Joaquín", "Valentina", "Bautista", "Catalina",
  "Benjamín", "Emilia", "Lautaro", "Julieta", "Santino", "Delfina", "Thiago",
  "Renata", "Facundo", "Micaela", "Ignacio", "Camila", "Nicolás", "Agustina",
  "Federico", "Lucía", "Matías", "Paula", "Gonzalo", "Florencia", "Ramiro",
  "Guadalupe", "Emiliano", "Rocío", "Alejo", "Milagros", "Franco", "Antonella",
  "Leandro", "Brenda", "Maximiliano", "Ayelén", "Gastón", "Carolina", "Iván",
];

const APELLIDOS = [
  "Ruiz", "Álvarez", "Fernández", "Gómez", "Sosa", "Romero", "Benítez",
  "Quiroga", "Ferreyra", "Ledesma", "Acosta", "Ocampo", "Villalba", "Correa",
  "Peralta", "Moyano", "Cabrera", "Ibarra", "Maldonado", "Coronel", "Aguirre",
  "Bianchi", "Zalazar", "Núñez", "Vera", "Ojeda", "Godoy", "Barrios",
  "Cardozo", "Escobar", "Rearte", "Miranda", "Silvero", "Duarte", "Pintos",
];

const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const codigo = (n: number) =>
  Array.from({ length: n }, () => ALFABETO[Math.floor(rand() * ALFABETO.length)]).join("");

/* -------------------------------------------------------------------------- */

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Falta DATABASE_URL");
  const sql = neon(url);

  const borrar = process.argv.includes("--borrar");

  if (borrar) {
    const r = await sql`delete from businesses where slug = ${SLUG} returning id`;
    console.log(r.length ? "Showroom borrado." : "No había showroom que borrar.");
    return;
  }

  // Empezar siempre de cero: si quedó de una corrida anterior, los números no
  // cierran porque se duplican los movimientos.
  await sql`delete from businesses where slug = ${SLUG}`;

  const [business] = (await sql`
    insert into businesses
      (slug, name, phone, brand_color, text_color, address, city, province,
       lat, lng, status)
    values
      -- 'paused' y no 'trial' a propósito: el cron de campañas sólo mira los
      -- comercios en trial o activos, así que así no sale todas las mañanas a
      -- mandarles notificaciones a trescientas tarjetas inventadas que no
      -- existen en ninguna billetera. El panel no mira el estado, o sea que las
      -- capturas salen igual.
      -- Y en plan 'mensual', no 'free': este comercio representa a un cliente
      -- que paga, y con 318 tarjetas sobre un tope de 10 el panel mostraría el
      -- cartel rojo de cupo lleno justo arriba de la captura que va a la
      -- portada. El modo captura ya lo esconde, pero el estado tiene que ser
      -- coherente igual, porque el panel también se abre a mano.
      (${SLUG}, 'Café Rivadavia', '+5493765550110', '#241633', '#FFFFFF',
       'Rivadavia 1180', 'Posadas', 'Misiones', -27.367, -55.896, 'paused')
    returning id, panel_token
  `) as Array<{ id: string; panel_token: string }>;

  await sql`update businesses set plan = 'mensual' where id = ${business.id}`;

  const [program] = (await sql`
    insert into programs
      (business_id, type, name, description, stamps_required, reward_text,
       min_minutes_between_scans, max_stamps_per_day, active)
    values
      (${business.id}, 'stamps', 'Café gratis cada 10',
       'Sumá un sello por compra. A los 10, el próximo es de regalo.',
       10, 'un café de regalo', 30, 2, true)
    returning id
  `) as Array<{ id: string }>;

  /*
   * Las tres campañas automáticas.
   *
   * Faltaban, y se notaba justo donde peor queda: éste es el comercio con
   * números de verdad, el que Santi abre para mostrarle el panel a un local, y
   * la sección de avisos aparecía vacía. Un panel que muestra 318 clientes y
   * cero avisos automáticos dice que la función no existe.
   *
   * Los `sent_count` no son inventados por lindos: son proporcionales a los
   * clientes sembrados, así que los números del panel cierran entre sí.
   */
  await sql`
    insert into campaigns
      (business_id, program_id, name, message, kind, inactive_days, stamps_left,
       active, sent_count, last_run_at)
    select ${business.id}::uuid, ${program.id}::uuid, n, m, k, d, sl, true, sc,
           now() - interval '1 day'
      from unnest(
             array['A un paso del premio','Hace rato que no venís','Cumpleaños'],
             array[
               '{nombre}, te faltan {faltan} sellos para {premio}. Te esperamos.',
               '{nombre}, hace rato no te vemos por {comercio}. Te guardamos tu tarjeta con los sellos que ya tenías.',
               '¡Feliz cumple, {nombre}! Pasá por {comercio} que te invitamos algo.'
             ],
             array['near_reward','inactive','birthday'],
             array[null, 30, null]::int[],
             array[2, null, null]::int[],
             array[214, 96, 31]
           ) as t(n, m, k, d, sl, sc)
  `;

  // Tres personas y no una: la tabla de movimientos del panel muestra quién
  // cargó cada sello, y con un solo empleado esa columna repite el mismo
  // nombre doce veces y no se entiende para qué sirve.
  const empleados = (await sql`
    insert into staff (business_id, name, pin, role, active)
    select ${business.id}::uuid, n, p, r, true
      from unnest(
             array['Mostrador','Rocío','Nahuel'],
             array['1234','2580','3690'],
             array['owner','cashier','cashier']
           ) as t(n, p, r)
    returning id
  `) as Array<{ id: string }>;

  /* --- Clientes ---------------------------------------------------------- */

  const nombres: string[] = [];
  const telefonos: string[] = [];
  const vistos = new Set<string>();

  for (let i = 0; i < CLIENTES; i++) {
    nombres.push(`${pick(NOMBRES)} ${pick(APELLIDOS)}`);
    let tel: string;
    do {
      tel = `+54937655${String(entre(10000, 99999))}`;
    } while (vistos.has(tel));
    vistos.add(tel);
    telefonos.push(tel);
  }

  const clientes = (await sql`
    insert into customers (business_id, name, phone, source, consent_text)
    select ${business.id}::uuid, n, p, 'qr',
           'Acepto recibir avisos de mi tarjeta de fidelidad.'
      from unnest(${nombres}::text[], ${telefonos}::text[]) as t(n, p)
    returning id
  `) as Array<{ id: string }>;

  /* --- Tarjetas ---------------------------------------------------------- */

  const serials: string[] = [];
  const tokens: string[] = [];
  const sellos: number[] = [];
  const visitas: number[] = [];
  const canjes: number[] = [];
  const gastado: number[] = [];
  const diasSinVenir: number[] = [];
  const diasDesdeAlta: number[] = [];

  for (let i = 0; i < CLIENTES; i++) {
    // Dos tercios siguen viniendo; el resto se fue enfriando. Esa mezcla es la
    // que hace que la sección "se están yendo" tenga a quién mostrar.
    //
    // El cuadrado del azar amontona a los activos en los últimos días en vez de
    // repartirlos parejo en el mes. Sin eso los números no cierran entre sí: el
    // panel muestra ochocientas visitas mensuales y cincuenta semanales, que es
    // el perfil de un negocio que se está muriendo, justo lo contrario de lo
    // que tiene que contar la captura.
    const activo = rand() < 0.62;
    const dias = activo ? Math.floor(rand() ** 2 * 26) : entre(22, 140);

    // Uno de cada ocho se anotó este mes. Sin esta franja el panel dice "11
    // nuevos en 30 días" sobre trescientos clientes, que es el retrato de un
    // programa estancado. A los recién llegados se les limitan las visitas:
    // treinta y ocho cafés en tres semanas no se los cree nadie, y además el
    // antifraude del propio producto no lo habría dejado pasar.
    const reciente = activo && rand() < 0.13;

    const v = reciente ? entre(2, 11) : activo ? entre(6, 38) : entre(2, 16);
    const canje = Math.floor(v / 10);

    serials.push(codigo(10));
    tokens.push(codigo(24));
    sellos.push(v % 10);
    visitas.push(v);
    canjes.push(canje);
    gastado.push(v * entre(2800, 6400));
    diasSinVenir.push(dias);
    diasDesdeAlta.push(reciente ? Math.max(dias + 1, entre(2, 29)) : dias + entre(5, 210));
  }

  const tarjetas = (await sql`
    insert into cards
      (program_id, customer_id, serial, auth_token, stamps, visits,
       redeemed_count, total_spent, last_visit_at, created_at)
    select ${program.id}::uuid, c.id, t.serial, t.token, t.stamps, t.visits,
           t.canjes, t.gastado,
           now() - (t.dias || ' days')::interval,
           now() - (t.alta || ' days')::interval
      from unnest(
             ${clientes.map((c) => c.id)}::uuid[],
             ${serials}::text[], ${tokens}::text[], ${sellos}::int[],
             ${visitas}::int[], ${canjes}::int[], ${gastado}::numeric[],
             ${diasSinVenir}::int[], ${diasDesdeAlta}::int[]
           ) as t(cid, serial, token, stamps, visits, canjes, gastado, dias, alta)
      join customers c on c.id = t.cid
    returning id
  `) as Array<{ id: string }>;

  /* --- Movimientos -------------------------------------------------------- */

  // El panel cuenta los números de arriba desde la tabla de movimientos, no
  // desde las tarjetas, así que sin esto las tarjetas existen pero el panel
  // muestra cero visitas registradas.
  const cardIds: string[] = [];
  const kinds: string[] = [];
  const deltas: number[] = [];
  const cuando: string[] = [];
  const staffIds: (string | null)[] = [];
  const montos: (number | null)[] = [];

  const AHORA = Date.now();

  /**
   * La marca de tiempo exacta de un movimiento ocurrido hace `dias` días.
   *
   * No alcanza con restar días enteros: todos los movimientos caerían a la
   * misma hora del reloj y la columna "cuándo" del panel mostraría doce veces
   * el mismo horario. Se le pone una hora de cafetería, entre las siete y las
   * ocho de la tarde, y nunca en el futuro.
   */
  function momento(dias: number): string {
    const d = new Date(AHORA - dias * 86400000);
    d.setHours(7 + Math.floor(rand() * 13), Math.floor(rand() * 60), 0, 0);
    if (d.getTime() > AHORA) d.setDate(d.getDate() - 1);
    return d.toISOString();
  }

  const staffPool = empleados.map((e) => e.id);

  tarjetas.forEach((t, i) => {
    cardIds.push(t.id);
    kinds.push("enroll");
    deltas.push(0);
    cuando.push(momento(diasDesdeAlta[i]));
    // El alta la hace el cliente solo desde el QR: no hay empleado detrás.
    staffIds.push(null);
    montos.push(null);

    // Un movimiento por visita, repartido entre el alta y la última vez que vino.
    // La curva no es lineal a propósito: el hábito se construye, así que las
    // visitas se amontonan cerca del presente en vez de estar repartidas parejo
    // desde el día del alta.
    const desde = diasDesdeAlta[i];
    const hasta = diasSinVenir[i];
    const n = Math.max(1, visitas[i]);

    // Las fechas van escritas debajo de cada sello en la tarjeta, y el propio
    // producto no deja sumar más de dos por día. Si la curva amontona tres en
    // la misma fecha, la captura muestra al sistema violando su propia regla
    // antifraude, que es justo lo que la página promete que no pasa.
    const porDia = new Map<number, number>();
    for (let v = 0; v < visitas[i]; v++) {
      let dia = hasta + Math.floor((desde - hasta) * Math.pow(v / n, 1.9));
      while ((porDia.get(dia) ?? 0) >= 2) dia++;
      porDia.set(dia, (porDia.get(dia) ?? 0) + 1);

      cardIds.push(t.id);
      kinds.push("stamp");
      deltas.push(1);
      cuando.push(momento(dia));
      staffIds.push(staffPool[Math.floor(rand() * staffPool.length)]);
      montos.push(entre(2800, 6400));
    }

    for (let c = 0; c < canjes[i]; c++) {
      cardIds.push(t.id);
      kinds.push("redeem");
      deltas.push(-10);
      cuando.push(momento(entre(hasta, desde)));
      staffIds.push(staffPool[Math.floor(rand() * staffPool.length)]);
      montos.push(null);
    }
  });

  // De a tandas: un insert con 6.000 filas revienta el límite de la conexión.
  const TANDA = 1500;
  for (let i = 0; i < cardIds.length; i += TANDA) {
    await sql`
      insert into transactions
        (card_id, business_id, staff_id, kind, delta_stamps, amount_ars, created_at)
      select t.cid, ${business.id}::uuid, t.sid, t.kind, t.delta, t.monto, t.cuando
        from unnest(
               ${cardIds.slice(i, i + TANDA)}::uuid[],
               ${staffIds.slice(i, i + TANDA)}::uuid[],
               ${kinds.slice(i, i + TANDA)}::text[],
               ${deltas.slice(i, i + TANDA)}::int[],
               ${montos.slice(i, i + TANDA)}::numeric[],
               ${cuando.slice(i, i + TANDA)}::timestamptz[]
             ) as t(cid, sid, kind, delta, monto, cuando)
    `;
  }

  /* --- Tarjeta de vitrina -------------------------------------------------- */

  // La captura de la tarjeta tiene que mostrar los DOS botones de billetera.
  // El de Google sólo aparece si la tarjeta tiene objeto emitido, y las 318 se
  // insertaron en bloque sin pasar por la emisión. Se emite una sola: la que la
  // portada fotografía. En Argentina casi nueve de cada diez celulares son
  // Android, así que una captura con un solo botón, y encima el de Apple,
  // cuenta exactamente al revés de lo que conviene.
  const [vitrina] = (await sql`
    select serial from cards
     where program_id = ${program.id}
     order by stamps desc, visits desc
     limit 1
  `) as Array<{ serial: string }>;

  if (vitrina && hasGoogleWallet()) {
    try {
      const suffix = `${SLUG}-stamps`;
      await google.upsertClass({
        suffix,
        issuerName: "Café Rivadavia",
        programName: "Café gratis cada 10",
        logoUri: `${process.env.NEXT_PUBLIC_SITE_URL ?? "https://fidy.com.ar"}/logo.png`,
        backgroundColor: "#241633",
        termsBody:
          "Sumá un sello por cada compra. Al llegar a 10, te llevás un café de regalo. Mostrá el código en la caja.",
      });

      const classId = google.classId(suffix);
      await sql`
        update programs
           set google_class_id = ${classId}, google_class_synced_at = now()
         where id = ${program.id}
      `;

      const ctx = await loadCardContext(vitrina.serial);
      if (ctx) await provisionGoogle(ctx);
      console.log(`Tarjeta de vitrina emitida en Google: ${vitrina.serial}`);
    } catch (err) {
      console.error("No se pudo emitir la tarjeta de vitrina:", (err as Error).message);
    }
  }

  const [resumen] = (await sql`
    select
      (select count(*) from cards where program_id = ${program.id})::int as tarjetas,
      (select coalesce(sum(redeemed_count),0) from cards where program_id = ${program.id})::int as premios,
      count(*) filter (where kind = 'stamp' and created_at >= now() - interval '30 days')::int as mes,
      count(*) filter (where kind = 'stamp' and created_at >= now() - interval '7 days')::int as semana
      from transactions where business_id = ${business.id}
  `) as Array<{ tarjetas: number; premios: number; mes: number; semana: number }>;

  console.log(`Café Rivadavia listo:
  ${resumen.tarjetas} clientes · ${resumen.mes} visitas en 30 días · ${resumen.semana} esta semana · ${resumen.premios} premios
  panel:  /panel/${business.panel_token}
  alta:   /alta/${SLUG}`);

  console.log(`\nSHOWROOM_TOKEN=${business.panel_token}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
