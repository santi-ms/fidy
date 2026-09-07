/**
 * Valida la sintaxis del SQL con el parser real de Postgres.
 *
 *   node scripts/sql-check.mjs
 *
 * Sirve para no descubrir un error de tipeo recién al aplicar el esquema
 * corriendo la migración, con la mitad de las tablas ya creadas.
 */

import PgQuery from "pg-query-emscripten";
import { readFileSync, readdirSync, existsSync } from "fs";

const files = ["db/schema.sql"];
if (existsSync("db/migrations")) {
  for (const f of readdirSync("db/migrations").sort()) {
    files.push(`db/migrations/${f}`);
  }
}

const pg = await new PgQuery();
let bad = 0;

for (const file of files) {
  const sql = readFileSync(file, "utf8");
  const result = pg.parse(sql);

  if (result.error) {
    bad++;
    console.log(`\x1b[31mFALLA\x1b[0m  ${file}`);
    console.log(`       ${result.error.message} (posición ${result.error.cursorpos})`);
    const around = sql.slice(
      Math.max(0, result.error.cursorpos - 120),
      result.error.cursorpos + 60
    );
    console.log(`       ...${around.replace(/\n/g, "\n       ")}`);
  } else {
    const stmts = result.parse_tree?.stmts?.length ?? 0;
    console.log(`\x1b[32mOK\x1b[0m     ${file} — ${stmts} sentencias`);
  }
}

process.exit(bad ? 1 : 0);
