/**
 * Prueba del libro de premios, de punta a punta.
 * Toca una sola tarjeta y restaura el estado al final.
 */
import "./_env";
import { sql } from "../src/lib/db";

const SERIAL = "5UXK6DPDCM";
const PIN = "1111";

async function estado() {
  const [c] = (await sql()`
    select c.id, c.stamps::int as sellos, c.redeemed_count::int as premios
      from cards c where c.serial = ${SERIAL}
  `) as Array<{ id: string; sellos: number; premios: number }>;
  const libro = (await sql()`
    select status, count(*)::int as n from rewards where card_id = ${c.id} group by status
  `) as Array<{ status: string; n: number }>;
  return { ...c, libro: Object.fromEntries(libro.map((x) => [x.status, x.n])) };
}

async function main() {
  const original = await estado();
  console.log("original:", JSON.stringify(original));

  try {
    // 9 sellos: el próximo completa.
    await sql()`update cards set stamps = 9, last_visit_at = null where serial = ${SERIAL}`;

    const r1 = await fetch("http://localhost:3000/api/scan", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ serial: SERIAL, staffPin: PIN }),
    });
    const d1 = (await r1.json()) as Record<string, unknown>;
    console.log("1. sello que completa:", JSON.stringify({ ok: d1.ok, msg: d1.message, pendientes: d1.premiosPendientes }));

    // Entregarlo.
    const r2 = await fetch("http://localhost:3000/api/premio", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ serial: SERIAL, staffPin: PIN }),
    });
    console.log("2. entrega:", JSON.stringify(await r2.json()));

    // Y de nuevo: tiene que rebotar.
    const r3 = await fetch("http://localhost:3000/api/premio", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ serial: SERIAL, staffPin: PIN }),
    });
    console.log("3. segunda entrega:", JSON.stringify(await r3.json()));

    console.log("libro final:", JSON.stringify(await estado()));
  } finally {
    const e = await estado();
    await sql()`delete from rewards where card_id = ${e.id}`;
    await sql()`
      update cards set stamps = ${original.sellos}, redeemed_count = ${original.premios}
       where serial = ${SERIAL}
    `;
    console.log("restaurado:", JSON.stringify(await estado()));
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
