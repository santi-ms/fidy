/**
 * El comercio de demostración.
 *
 *   npx tsx --env-file=.env.local scripts/demo.ts
 *
 * Es el destino de dos cosas: el QR de la portada ("probala en tu propio
 * celular") y la tarjeta NFC que se lleva en el bolsillo a las visitas en frío.
 *
 * Por qué tiene que ser un comercio aparte y no uno real: la tarjeta de
 * demostración se apoya en cinco locales distintos la misma mañana. Si apuntara
 * al café de un cliente, cada visita le metería clientes inventados en la base
 * a ese comercio, y le ensuciaría los números que le vendimos como su prueba
 * más importante.
 *
 * Dos decisiones que parecen raras y no lo son:
 *
 *   · plan 'mensual', no 'free'. El plan gratis corta a las diez tarjetas y acá
 *     se anota cualquiera que escanee el QR de la portada. Con el tope puesto,
 *     la demostración deja de funcionar el día once, en silencio.
 *   · status 'paused'. El cron de campañas sólo mira comercios en 'trial' o
 *     'active', así que así no sale todas las mañanas a mandarle "hace rato que
 *     no venís por Café Fidy" a gente que sólo estaba probando una página.
 */

import "./_env";
import { neon } from "@neondatabase/serverless";
import { createBusiness } from "../src/lib/admin";

const SLUG = "demo-fidy";

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("Falta DATABASE_URL");
  const sql = neon(process.env.DATABASE_URL);

  if (process.argv.includes("--borrar")) {
    const r = await sql`delete from businesses where slug = ${SLUG} returning id`;
    console.log(r.length ? "Comercio de demostración borrado." : "No había nada que borrar.");
    return;
  }

  const existente = (await sql`
    select slug, panel_token from businesses where slug = ${SLUG}
  `) as Array<{ slug: string; panel_token: string }>;

  if (existente.length) {
    console.log("Ya existía. No se toca, para no perder los clientes que se anotaron.");
    imprimir(existente[0].slug, existente[0].panel_token);
    return;
  }

  const r = await createBusiness({
    name: "Café Fidy",
    slug: SLUG,
    // El violeta de la marca: cuando la tarjeta aparece en la billetera del
    // comerciante, lo que ve es Fidy.
    brandColor: "#241633",
    textColor: "#FFFFFF",
    city: "Posadas",
    programType: "stamps",
    programName: "Juntá 10 sellos",
    stampsRequired: 10,
    rewardText: "un café de regalo",
    stampIcon: "coffee",
    staffPin: "1111",
  });

  // Sin tope y fuera del alcance del cron. Ver el comentario de arriba.
  await sql`
    update businesses
       set plan = 'mensual', plan_started_at = now(), status = 'paused'
     where slug = ${SLUG}
  `;

  console.log(
    r.googleError
      ? `Creado, pero Google falló: ${r.googleError}`
      : "Creado, con su clase en Google Wallet."
  );
  imprimir(SLUG, r.panelToken);
}

function imprimir(slug: string, panelToken: string) {
  const sitio = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://fidy.com.ar").replace(/\/$/, "");
  console.log(`
${"─".repeat(66)}

  Para la tarjeta NFC del bolsillo, grabá esta URL:

      ${sitio}/alta/${slug}

  Para que aparezca el QR en la portada, cargá esta variable en Vercel:

      NEXT_PUBLIC_DEMO_SLUG=${slug}

  El cartel imprimible, por si querés llevar uno de papel de respaldo:

      ${sitio}/cartel/${slug}

  El panel, para mirar cuánta gente probó la demostración (son contactos
  tibios: escanearon tu tarjeta parados adentro de un local):

      ${sitio}/panel/${panelToken}
`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
