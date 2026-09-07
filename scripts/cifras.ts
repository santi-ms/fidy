/**
 * Los números reales de la portada, contados contra la base.
 *
 *   npx tsx --env-file=.env.local scripts/cifras.ts
 *
 * Existe porque `src/lib/db-portada.ts` dejó de contar y pasó a tener las
 * cifras escritas a mano. Este script hace la cuenta que hacía antes, así que
 * es la forma de saber qué poner ahí cuando haya que actualizarlas.
 */

import "./_env";
import { sql } from "../src/lib/db";
import { COMERCIOS, TARJETAS, SELLOS_30_DIAS, ACTUALIZADO } from "../src/lib/db-portada";

/** Comercios que no cuentan porque no son de nadie. */
const DEMOS = ["cafe-rivadavia", "demo-fidy"];

async function main() {
  const [comercios, tarjetas, sellos] = await Promise.all([
    sql()`
      select count(*)::int as n from businesses
       where status in ('trial','active')
         and slug <> all(${DEMOS}) and slug not like 'fidy-demo-%'
    `,
    sql()`
      select count(*)::int as n
        from cards c
        join programs p   on p.id = c.program_id
        join businesses b on b.id = p.business_id
       where c.status = 'active'
         and b.slug <> all(${DEMOS}) and b.slug not like 'fidy-demo-%'
    `,
    sql()`
      select count(*)::int as n
        from transactions t
        join businesses b on b.id = t.business_id
       where t.kind in ('stamp','points')
         and t.created_at >= now() - interval '30 days'
         and b.slug <> all(${DEMOS}) and b.slug not like 'fidy-demo-%'
    `,
  ]);

  const n = (r: unknown) => (r as Array<{ n: number }>)[0]?.n ?? 0;

  const real = { comercios: n(comercios), tarjetas: n(tarjetas), sellos30: n(sellos) };
  const puesto = { comercios: COMERCIOS, tarjetas: TARJETAS, sellos30: SELLOS_30_DIAS };

  const fila = (nombre: string, r: number, p: number) =>
    `  ${nombre.padEnd(22)} base: ${String(r).padStart(5)}   portada: ${String(p).padStart(5)}` +
    (r === p ? "" : "   ← distinto");

  console.log(`\nCifras de la portada (escritas el ${ACTUALIZADO})\n`);
  console.log(fila("comercios", real.comercios, puesto.comercios));
  console.log(fila("tarjetas", real.tarjetas, puesto.tarjetas));
  console.log(fila("sellos 30 días", real.sellos30, puesto.sellos30));
  console.log(`\nSe editan en src/lib/db-portada.ts\n`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
