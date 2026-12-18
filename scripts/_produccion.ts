/**
 * El freno de mano de los scripts que escriben.
 *
 * El problema que resuelve: el `.env.local` que se baja de Vercel apunta a la
 * base de producción. Quien clona el repositorio y corre `npm run seed` "para
 * ver qué hace" no está tocando un entorno de prueba: está escribiendo en los
 * comercios que hoy tienen clientes con tarjetas en la billetera.
 *
 * Cómo decide si es producción: no mira la cadena de conexión —eso obligaría a
 * escribir el host real en el repositorio, que es justo lo que no queremos—
 * sino que le pregunta a la base. Si adentro hay comercios que no son de
 * demostración, o tarjetas activas, entonces es de alguien.
 *
 * Es un freno, no una cerradura: se pasa escribiendo SI, o con FIDY_SI=1 para
 * lo automatizado. Sirve para el error distraído, que es el que de verdad pasa.
 */

import { createInterface } from "node:readline";
import { sql } from "../src/lib/db";

/** Comercios que no son de nadie: están para probar y para las capturas. */
const DEMOS = ["cafe-rivadavia", "demo-fidy", "cafe-demo"];

export interface QueHayAdentro {
  comercios: number;
  tarjetas: number;
  esProduccion: boolean;
}

/** Le pregunta a la base si tiene datos de alguien. */
export async function queHayAdentro(): Promise<QueHayAdentro> {
  try {
    const [comercios, tarjetas] = await Promise.all([
      sql()`
        select count(*)::int as n from businesses
         where slug <> all(${DEMOS}) and slug not like 'fidy-demo-%'
      `,
      sql()`select count(*)::int as n from cards where status = 'active'`,
    ]);
    // Mismo desenvuelto que scripts/cifras.ts: el driver por HTTP devuelve un
    // tipo unión que no se deja indexar sin ayuda.
    const n = (r: unknown) => (r as Array<{ n: number }>)[0]?.n ?? 0;
    const c = n(comercios);
    const t = n(tarjetas);
    return { comercios: c, tarjetas: t, esProduccion: c > 0 || t > 0 };
  } catch {
    // Base vacía o todavía sin esquema: no hay nada que proteger.
    return { comercios: 0, tarjetas: 0, esProduccion: false };
  }
}

async function preguntar(texto: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await new Promise<string>((resolve) => rl.question(texto, resolve));
  } finally {
    rl.close();
  }
}

/**
 * Corta el script si la base tiene datos de verdad y nadie lo confirmó.
 *
 * @param queVaAHacer  En infinitivo y en criollo: "cargar el comercio de
 *                     prueba", "aplicar el esquema y las migraciones".
 */
export async function frenoDeMano(queVaAHacer: string): Promise<void> {
  const hay = await queHayAdentro();
  if (!hay.esProduccion) return;

  const partes: string[] = [];
  if (hay.comercios > 0) {
    partes.push(`${hay.comercios} comercio${hay.comercios === 1 ? "" : "s"} de verdad`);
  }
  if (hay.tarjetas > 0) {
    partes.push(
      `${hay.tarjetas} tarjeta${hay.tarjetas === 1 ? "" : "s"} activa${
        hay.tarjetas === 1 ? "" : "s"
      } en billeteras de clientes`,
    );
  }

  console.log(
    `\n\x1b[33m┌─ Pará un segundo ─────────────────────────────────────────┐\x1b[0m\n` +
      `\x1b[33m│\x1b[0m  La base a la que estás conectado tiene ${partes.join(" y ")}.\n` +
      `\x1b[33m│\x1b[0m\n` +
      `\x1b[33m│\x1b[0m  Estás por \x1b[1m${queVaAHacer}\x1b[0m ahí adentro.\n` +
      `\x1b[33m│\x1b[0m\n` +
      `\x1b[33m│\x1b[0m  Si querías una base de prueba, cortá con Ctrl+C y cambiá\n` +
      `\x1b[33m│\x1b[0m  DATABASE_URL en tu .env.local. Está explicado en\n` +
      `\x1b[33m│\x1b[0m  docs/DESARROLLO.md, "Trabajar sin romper producción".\n` +
      `\x1b[33m└───────────────────────────────────────────────────────────┘\x1b[0m\n`,
  );

  if (process.env.FIDY_SI === "1") {
    console.log("FIDY_SI=1, sigo.\n");
    return;
  }

  if (!process.stdin.isTTY) {
    console.error(
      "No hay nadie para preguntarle (la entrada no es una terminal).\n" +
        "Si de verdad lo querés, corré con FIDY_SI=1 adelante.\n",
    );
    process.exit(1);
  }

  const r = (await preguntar("Escribí SI para seguir: ")).trim();
  if (r !== "SI") {
    console.log("Listo, no toqué nada.\n");
    process.exit(0);
  }
  console.log("");
}
