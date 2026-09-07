/**
 * Carga un comercio de prueba con su programa de sellos y sus campañas.
 *
 *   npx tsx scripts/seed.ts
 *
 * Sirve para tener algo con qué probar el circuito completo sin cargar datos a
 * mano. Es idempotente: se puede correr las veces que haga falta.
 */

import "./_env";
import { neon } from "@neondatabase/serverless";
import { frenoDeMano } from "./_produccion";

const SLUG = "cafe-demo";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("\nFalta DATABASE_URL en .env.local\n");
    process.exit(1);
  }

  await frenoDeMano("cargar el comercio de prueba");

  const sql = neon(url);

  /* --- Comercio ----------------------------------------------------------- */

  const [business] = (await sql`
    insert into businesses
      (slug, name, phone, brand_color, text_color, address, city, province,
       lat, lng, status)
    values
      (${SLUG}, 'Café Demo', '+5491123456789', '#1C1A17', '#FFFFFF',
       'Av. Corrientes 1234', 'CABA', 'Buenos Aires',
       -34.603722, -58.381592, 'trial')
    on conflict (slug) do update set name = excluded.name
    returning id, name, slug, panel_token
  `) as Array<{ id: string; name: string; slug: string; panel_token: string }>;

  console.log(`Comercio: ${business.name} (${business.slug})`);

  /* --- Programa ----------------------------------------------------------- */

  const existing = (await sql`
    select id from programs
     where business_id = ${business.id} and type = 'stamps'
     limit 1
  `) as Array<{ id: string }>;

  let programId: string;

  if (existing.length) {
    programId = existing[0].id;
    console.log("Programa de sellos: ya existía");
  } else {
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
    programId = program.id;
    console.log("Programa de sellos: creado");
  }

  /* --- Empleado ----------------------------------------------------------- */

  const staff = (await sql`
    select id from staff where business_id = ${business.id} and pin = '1234' limit 1
  `) as Array<{ id: string }>;

  if (staff.length === 0) {
    await sql`
      insert into staff (business_id, name, pin, role, active)
      values (${business.id}, 'Mostrador', '1234', 'owner', true)
    `;
    console.log("Empleado de prueba: creado (PIN 1234)");
  } else {
    console.log("Empleado de prueba: ya existía");
  }

  /* --- Campañas automáticas ----------------------------------------------- */

  const campaigns = [
    {
      kind: "inactive",
      name: "Hace rato que no venís",
      message:
        "{nombre}, hace rato no te vemos por {comercio}. Te guardamos tu tarjeta con los sellos que ya tenías.",
      inactive_days: 30,
      stamps_left: null as number | null,
    },
    {
      kind: "near_reward",
      name: "A un paso del premio",
      message: "{nombre}, te faltan {faltan} sellos para {premio}. Te esperamos.",
      inactive_days: null as number | null,
      stamps_left: 2,
    },
    {
      kind: "birthday",
      name: "Cumpleaños",
      message: "¡Feliz cumple, {nombre}! Pasá por {comercio} que te invitamos algo.",
      inactive_days: null as number | null,
      stamps_left: null as number | null,
    },
  ];

  let created = 0;
  for (const c of campaigns) {
    const exists = (await sql`
      select id from campaigns
       where business_id = ${business.id} and kind = ${c.kind}
       limit 1
    `) as Array<{ id: string }>;

    if (exists.length === 0) {
      await sql`
        insert into campaigns
          (business_id, program_id, name, message, kind, inactive_days, stamps_left, active)
        values
          (${business.id}, ${programId}, ${c.name}, ${c.message}, ${c.kind},
           ${c.inactive_days}, ${c.stamps_left}, true)
      `;
      created++;
    }
  }
  console.log(
    created > 0
      ? `Campañas automáticas: ${created} creadas`
      : "Campañas automáticas: ya existían"
  );

  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(
    /\/$/,
    ""
  );

  console.log(`
${"─".repeat(64)}

  Listo. Para probar el circuito:

  1. Alta del cliente, que es lo que abre el QR del mostrador:
     ${site}/alta/${SLUG}

  2. Después del alta te lleva a la tarjeta, con los botones para
     guardarla en la billetera.

  3. Escáner del empleado, con el PIN 1234:
     ${site}/scan

  4. Panel del comercio (este link es la llave, no lo compartas):
     ${site}/panel/${business.panel_token}

  5. Cartel para imprimir y poner en el mostrador:
     ${site}/cartel/${SLUG}

  Acordate del antifraude: la misma tarjeta no puede sumar dos sellos
  seguidos antes de 30 minutos, ni más de 2 por día. Si estás probando y
  te lo bloquea, está funcionando bien.
`);
}

main().catch((err) => {
  console.error("\nError:", err);
  process.exit(1);
});
