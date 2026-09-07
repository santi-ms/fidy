/**
 * Aplica el esquema a la base.
 *
 *   npx tsx scripts/db-apply.ts
 *
 * Parte el archivo en sentencias y las manda de a una, porque el driver por
 * HTTP de Neon no acepta varios comandos en la misma consulta. El separador
 * respeta los bloques delimitados con `$fn$`, donde los punto y coma son parte
 * del cuerpo de la función y no cortan nada.
 */

import "./_env";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { frenoDeMano } from "./_produccion";

/** Corta un archivo SQL en sentencias, sin romper los cuerpos de función. */
export function splitStatements(sql: string): string[] {
  const out: string[] = [];
  let buffer = "";
  let tag: string | null = null;

  for (const line of sql.split("\n")) {
    // Un delimitador tipo $fn$ o $$ abre y cierra el cuerpo de una función.
    const markers = line.match(/\$[a-zA-Z_]*\$/g) ?? [];
    for (const m of markers) {
      if (tag === null) tag = m;
      else if (tag === m) tag = null;
    }

    buffer += line + "\n";

    if (tag === null && /;\s*$/.test(line)) {
      const stmt = buffer.trim();
      // Descartar los bloques que son solo comentarios.
      const meaningful = stmt
        .split("\n")
        .some((l) => l.trim() && !l.trim().startsWith("--"));
      if (meaningful) out.push(stmt);
      buffer = "";
    }
  }

  const tail = buffer.trim();
  if (tail && tail.split("\n").some((l) => l.trim() && !l.trim().startsWith("--"))) {
    out.push(tail);
  }

  return out;
}

/** Primera línea significativa, para mostrar en el log. */
function label(stmt: string): string {
  const clean = stmt
    .split("\n")
    .filter((l) => l.trim() && !l.trim().startsWith("--"))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  return clean.length > 68 ? clean.slice(0, 68) + "..." : clean;
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error(
      "\nFalta DATABASE_URL en .env.local.\n" +
        "Es la cadena de conexión de Neon, la que empieza con postgresql://\n"
    );
    process.exit(1);
  }

  await frenoDeMano("aplicar el esquema y todas las migraciones");

  const files = ["db/schema.sql"];
  if (existsSync("db/migrations")) {
    for (const f of readdirSync("db/migrations").sort()) {
      files.push(`db/migrations/${f}`);
    }
  }

  const sql = neon(url);
  let applied = 0;
  let failed = 0;

  for (const file of files) {
    const statements = splitStatements(readFileSync(file, "utf8"));
    console.log(`\n${file} — ${statements.length} sentencias`);

    for (const stmt of statements) {
      try {
        await sql.query(stmt);
        applied++;
        console.log(`  \x1b[32mok\x1b[0m   ${label(stmt)}`);
      } catch (err) {
        failed++;
        console.log(`  \x1b[31mERR\x1b[0m  ${label(stmt)}`);
        console.log(`       ${(err as Error).message}`);
      }
    }
  }

  console.log(
    `\n${applied} aplicadas, ${failed} con error.\n` +
      (failed === 0 ? "La base quedó lista.\n" : "Revisá los errores de arriba.\n")
  );
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error("\nError:", err);
  process.exit(1);
});
