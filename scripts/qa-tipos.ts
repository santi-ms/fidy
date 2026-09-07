/**
 * QA de los seis tipos de programa, sin crear ni una sola clase nueva en Google.
 *
 *   npx tsx --env-file=.env.local scripts/qa-tipos.ts --crear
 *   npx tsx --env-file=.env.local scripts/qa-tipos.ts --probar
 *   npx tsx --env-file=.env.local scripts/qa-tipos.ts --borrar
 *
 * Por qué NO se usa POST /api/admin/business ni createBusiness(): ese camino
 * llama a google.upsertClass() (src/lib/admin.ts:302) y crea una clase nueva por
 * comercio. Las clases de Google no se pueden borrar nunca y la cuenta está bajo
 * revisión, así que seis altas de prueba serían seis clases basura para siempre.
 *
 * Acá los comercios se siembran por SQL y se les escribe a mano
 * `programs.google_class_id` apuntando a una clase que YA existe. provisionGoogle()
 * saca el sufijo de clase de esa columna (src/lib/sync-card.ts:155), así que la
 * emisión crea OBJETOS —que sí se pueden vencer con expireObject()— colgando de
 * una clase vieja. Cero clases nuevas.
 *
 * Variables opcionales:
 *   BASE_URL          dónde corre la app. Default http://localhost:3000
 *   QA_CLASS_SUFFIX   qué clase reutilizar. Default demo-fidy-stamps
 */

import "./_env";
import { neon } from "@neondatabase/serverless";
import { mkdirSync, writeFileSync } from "node:fs";
import * as google from "../src/lib/google-wallet";
import { loadCardContext } from "../src/lib/db";
import { cardFace } from "../src/lib/loyalty";
import { hasGoogleWallet, hasAppleWallet } from "../src/lib/env";

const BASE = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const CLASE = process.env.QA_CLASS_SUFFIX ?? "demo-fidy-stamps";
const PREFIJO = "qa-";
const SALIDA = "tmp/qa";

/* -------------------------------------------------------------------------- */
/*  Los seis casos                                                             */
/* -------------------------------------------------------------------------- */

interface Caso {
  tipo: string;
  slug: string;
  nombre: string;
  programa: string;
  descripcion: string;
  stampsRequired: number | null;
  rewardText: string | null;
  pointsPerUnit: number | null;
  tiers: Array<{ name: string; threshold: number; value: number }> | null;
  monthlyQuota: number | null;
  initialBalance: number | null;
  /** Montos de cada escaneo, en orden. 0 = escaneo sin monto. */
  escaneos: number[];
  /** Lo que la cara del pase TENDRÍA que decir si todo estuviera bien. */
  espero: string;
}

const CASOS: Caso[] = [
  {
    tipo: "stamps",
    slug: `${PREFIJO}sellos`,
    nombre: "QA Sellos",
    programa: "Café gratis cada 10",
    descripcion: "Sumá un sello por compra. A los 10, el próximo es de regalo.",
    stampsRequired: 10,
    rewardText: "un café de regalo",
    pointsPerUnit: null,
    tiers: null,
    monthlyQuota: null,
    initialBalance: null,
    escaneos: [0, 0],
    espero: "Sellos 2 de 10 · Te faltan 8",
  },
  {
    tipo: "points",
    slug: `${PREFIJO}puntos`,
    nombre: "QA Puntos",
    programa: "Puntos Bigotes",
    descripcion: "1 punto cada $100. Canjealos por una bolsa de alimento.",
    stampsRequired: null,
    rewardText: "una bolsa de alimento",
    pointsPerUnit: 0.01, // 1 punto cada $100
    tiers: null,
    monthlyQuota: null,
    initialBalance: null,
    escaneos: [12000, 150, 90],
    espero: "Puntos 121 (12000·0.01 + 150·0.01 + 90·0.01 = 122,4 sin truncar)",
  },
  {
    tipo: "discount",
    slug: `${PREFIJO}descuento`,
    nombre: "QA Descuento",
    programa: "Descuento por nivel",
    descripcion: "Tu descuento sube a medida que volvés.",
    stampsRequired: null,
    rewardText: null,
    pointsPerUnit: null,
    tiers: [
      { name: "Bronce", threshold: 0, value: 5 },
      { name: "Plata", threshold: 50000, value: 10 },
      { name: "Oro", threshold: 150000, value: 15 },
    ],
    monthlyQuota: null,
    initialBalance: null,
    escaneos: [60000],
    espero: "Descuento 10% · Nivel Plata",
  },
  {
    tipo: "cashback",
    slug: `${PREFIJO}cashback`,
    nombre: "QA Cashback",
    programa: "Te devolvemos saldo",
    descripcion: "Te devolvemos un porcentaje de cada compra como saldo.",
    stampsRequired: null,
    rewardText: null,
    pointsPerUnit: null,
    tiers: [
      { name: "Bronce", threshold: 0, value: 5 },
      { name: "Plata", threshold: 50000, value: 8 },
      { name: "Oro", threshold: 150000, value: 12 },
    ],
    monthlyQuota: null,
    initialBalance: null,
    escaneos: [10000],
    espero: "Saldo $500 · Nivel Bronce",
  },
  {
    tipo: "membership",
    slug: `${PREFIJO}abono`,
    nombre: "QA Abono",
    programa: "Abono 8 clases",
    descripcion: "Ocho consumos por mes incluidos en la cuota.",
    stampsRequired: null,
    rewardText: null,
    pointsPerUnit: null,
    tiers: null,
    monthlyQuota: 8,
    initialBalance: null,
    escaneos: [0, 0],
    espero: "Plan Abono 8 clases · Usados 2/8, y CERO movimientos de canje",
  },
  {
    tipo: "giftcard",
    slug: `${PREFIJO}giftcard`,
    nombre: "QA Gift card",
    programa: "Gift card $5.000",
    descripcion: "Saldo para gastar cuando quieras.",
    stampsRequired: null,
    rewardText: null,
    pointsPerUnit: null,
    tiers: null,
    monthlyQuota: null,
    initialBalance: 5000,
    escaneos: [1200, 9000], // el segundo excede el saldo a propósito
    espero: "Saldo $3800 y el segundo escaneo RECHAZADO por saldo insuficiente",
  },
];

/* -------------------------------------------------------------------------- */

function db() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Falta DATABASE_URL");
  return neon(url);
}

async function post(path: string, body: unknown) {
  const res = await fetch(BASE + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  return { status: res.status, data };
}

/* -------------------------------------------------------------------------- */
/*  Sembrar                                                                    */
/* -------------------------------------------------------------------------- */

async function crear() {
  const sql = db();

  if (!hasGoogleWallet()) {
    console.log("Aviso: sin GOOGLE_* configurado no se emite ningún objeto.\n");
  }

  // La clase se reutiliza; si no existe, mejor enterarse acá y no a mitad de la
  // prueba con seis comercios ya sembrados.
  if (hasGoogleWallet()) {
    try {
      await google.getClass(CLASE);
      console.log(`Clase reutilizada: ${google.classId(CLASE)}\n`);
    } catch {
      throw new Error(
        `La clase "${CLASE}" no existe en la cuenta. Elegí una que ya esté ` +
          `(npm run google:clases) y pasala en QA_CLASS_SUFFIX. NO crees una nueva.`
      );
    }
  }

  const classId = hasGoogleWallet() ? google.classId(CLASE) : null;

  for (const c of CASOS) {
    await sql`delete from businesses where slug = ${c.slug}`;

    const [b] = (await sql`
      insert into businesses
        (slug, name, phone, brand_color, text_color, city, status, plan)
      values
        (${c.slug}, ${c.nombre}, '+5491100000000', '#241633', '#FFFFFF',
         'Posadas', 'paused', 'mensual')
      returning id, panel_token
    `) as Array<{ id: string; panel_token: string }>;

    // min_minutes_between_scans en 0 y el tope diario alto A PROPÓSITO: así el
    // script puede encadenar escaneos. Para reproducir los hallazgos del
    // antifraude, poné 30 y 2 y repetí el escaneo dentro de la media hora.
    await sql`
      insert into programs
        (business_id, type, name, description, stamps_required, reward_text,
         points_per_unit, tiers, monthly_quota, initial_balance,
         min_minutes_between_scans, max_stamps_per_day,
         google_class_id, google_class_synced_at, active)
      values
        (${b.id}, ${c.tipo}, ${c.programa}, ${c.descripcion},
         ${c.stampsRequired}, ${c.rewardText}, ${c.pointsPerUnit},
         ${c.tiers ? JSON.stringify(c.tiers) : null}::jsonb,
         ${c.monthlyQuota}, ${c.initialBalance},
         0, 99,
         ${classId}, ${classId ? new Date().toISOString() : null}, true)
    `;

    console.log(
      `  ${c.tipo.padEnd(11)} /alta/${c.slug.padEnd(14)} panel: /panel/${b.panel_token}`
    );
  }

  console.log(`\nSembrados ${CASOS.length} comercios. Ninguna clase nueva.\n`);
}

/* -------------------------------------------------------------------------- */
/*  Probar                                                                     */
/* -------------------------------------------------------------------------- */

async function probar() {
  const sql = db();
  mkdirSync(SALIDA, { recursive: true });

  for (const c of CASOS) {
    console.log(`\n${"─".repeat(74)}\n${c.tipo.toUpperCase()}  (${c.slug})`);
    console.log(`  espero: ${c.espero}`);

    /* --- Alta ------------------------------------------------------------ */

    const tel = `11${String(Date.now()).slice(-8)}`;
    const alta = await post("/api/enroll", {
      slug: c.slug,
      name: "Ana Gómez",
      phone: tel,
      consent: true,
    });

    const serial = alta.data?.serial as string | undefined;
    if (!serial) {
      console.log(`  ALTA FALLÓ ${alta.status}: ${JSON.stringify(alta.data)}`);
      continue;
    }
    console.log(`  alta: ${serial}   objeto Google: ${alta.data?.googleSaveUrl ? "sí" : "NO"}`);

    /* --- Escaneos -------------------------------------------------------- */

    for (const monto of c.escaneos) {
      const r = await post("/api/scan", {
        serial,
        amount: monto > 0 ? monto : undefined,
      });
      const etiqueta = monto > 0 ? `$${monto}` : "sin monto";
      console.log(
        `  escaneo ${etiqueta.padEnd(11)} ${r.status}  ${
          r.data?.ok ? String(r.data?.message) : String(r.data?.error)
        }`
      );
    }

    /* --- Qué quedó en la base ------------------------------------------- */

    const [row] = (await sql`
      select c.stamps, c.points::float8 as points, c.balance::float8 as balance,
             c.tier, c.redeemed_count, c.total_spent::float8 as total_spent,
             c.last_message,
             (select coalesce(sum(delta_stamps),0)::int from transactions t where t.card_id = c.id) as ds,
             (select coalesce(sum(delta_points),0)::float8 from transactions t where t.card_id = c.id) as dp,
             (select coalesce(sum(delta_balance),0)::float8 from transactions t where t.card_id = c.id) as dbal,
             (select string_agg(t.kind, ',' order by t.created_at) from transactions t where t.card_id = c.id) as kinds
        from cards c where c.serial = ${serial}
    `) as Array<{
      stamps: number;
      points: number;
      balance: number;
      tier: string | null;
      redeemed_count: number;
      total_spent: number;
      last_message: string | null;
      ds: number;
      dp: number;
      dbal: number;
      kinds: string | null;
    }>;

    console.log(
      `  tarjeta:  sellos=${row.stamps} puntos=${row.points} saldo=${row.balance} ` +
        `nivel=${row.tier ?? "null"} canjes=${row.redeemed_count} gastado=${row.total_spent}`
    );
    console.log(`  movimientos: ${row.kinds ?? "(ninguno)"}`);

    // El libro tiene que reconstruir el saldo. El alta de una gift card carga
    // saldo sin asiento, así que ahí el descuadre esperado es initial_balance.
    const inicial = c.initialBalance ?? 0;
    const descuadres = [
      row.ds !== row.stamps ? `sellos ${row.ds} vs ${row.stamps}` : null,
      Math.abs(row.dp - row.points) > 0.001 ? `puntos ${row.dp} vs ${row.points}` : null,
      Math.abs(row.dbal + inicial - row.balance) > 0.001
        ? `saldo ${row.dbal} + inicial ${inicial} vs ${row.balance}`
        : null,
    ].filter(Boolean);

    console.log(
      descuadres.length
        ? `  DESCUADRE: ${descuadres.join(" · ")}`
        : "  deltas: cierran contra el saldo"
    );

    /* --- La cara del pase ------------------------------------------------ */

    const ctx = await loadCardContext(serial);
    if (ctx) {
      const f = cardFace(ctx.card, ctx.program);
      console.log(
        `  cara:     ${f.primaryLabel} "${f.primaryValue}" · ` +
          `${f.secondaryLabel} "${f.secondaryValue}"`
      );
      for (const [k, v] of Object.entries(f)) {
        if (typeof v === "string" && /^(—|undefined|null|NaN|)$/.test(v)) {
          console.log(`  CARA VACÍA: ${k} = "${v}"`);
        }
      }
    }
    console.log(`  push:     "${row.last_message ?? "(ninguno)"}"`);

    /* --- Lo que Google guardó de verdad ---------------------------------- */

    if (hasGoogleWallet()) {
      try {
        const obj = (await google.getObject(serial)) as Record<string, any>;
        console.log(
          `  google:   ${obj?.loyaltyPoints?.label} "${obj?.loyaltyPoints?.balance?.string}" · ` +
            `${obj?.secondaryLoyaltyPoints?.label ?? "(sin secundario)"} ` +
            `"${obj?.secondaryLoyaltyPoints?.balance?.string ?? ""}" · estado ${obj?.state}`
        );
      } catch (err) {
        console.log(`  google:   NO EXISTE EL OBJETO (${(err as Error).message})`);
      }
    }

    /* --- El pkpass de Apple ---------------------------------------------- */

    if (hasAppleWallet()) {
      const res = await fetch(`${BASE}/api/wallet/pass/${serial}`);
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        const archivo = `${SALIDA}/${c.tipo}-${serial}.pkpass`;
        writeFileSync(archivo, buf);
        console.log(`  apple:    ${archivo} (${buf.length} bytes)`);
      } else {
        console.log(`  apple:    FALLÓ ${res.status}`);
      }
    }

    console.log(`  mirar:    ${BASE}/t/${serial}   ${BASE}/cartel/${c.slug}`);
  }

  console.log(
    `\n${"─".repeat(74)}\n` +
      `Para ver el pass.json de Apple:\n` +
      `  Copy-Item ${SALIDA}\\<archivo>.pkpass x.zip; Expand-Archive x.zip -Force -Destination x; ` +
      `Get-Content x\\pass.json\n`
  );
}

/* -------------------------------------------------------------------------- */
/*  Borrar                                                                     */
/* -------------------------------------------------------------------------- */

async function borrar() {
  const sql = db();

  const cards = (await sql`
    select c.serial
      from cards c
      join programs   p on p.id = c.program_id
      join businesses b on b.id = p.business_id
     where b.slug like ${PREFIJO + "%"}
  `) as Array<{ serial: string }>;

  // Primero vencer los objetos: después del delete no quedan los seriales.
  // Vencer es lo más parecido a borrar que existe en Google: el objeto
  // desaparece de la billetera del cliente y la clase queda intacta.
  for (const { serial } of cards) {
    if (!hasGoogleWallet()) break;
    try {
      await google.expireObject(serial);
      console.log(`  vencido ${serial}`);
    } catch (err) {
      console.log(`  no se pudo vencer ${serial}: ${(err as Error).message}`);
    }
  }

  const borrados = await sql`
    delete from businesses where slug like ${PREFIJO + "%"} returning slug
  `;
  console.log(`\nBorrados ${borrados.length} comercios de prueba.\n`);
}

/* -------------------------------------------------------------------------- */

async function main() {
  if (process.argv.includes("--crear")) return crear();
  if (process.argv.includes("--probar")) return probar();
  if (process.argv.includes("--borrar")) return borrar();
  console.log(
    "Usá --crear, --probar o --borrar.\n" +
      "  --crear   siembra seis comercios (uno por tipo) reutilizando una clase existente\n" +
      "  --probar  alta + escaneos + auditoría de deltas + cara del pase en las dos billeteras\n" +
      "  --borrar  vence los objetos de Google y borra los comercios de prueba\n"
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
