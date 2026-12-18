/**
 * Verificación completa: tipos, tests, SQL y build de producción.
 *
 *   npm run verificar
 *
 * Compila contra `.next-verify` y no contra `.next`. `next dev` y `next build`
 * usan la misma carpeta por defecto, así que verificar el build mientras el
 * servidor de desarrollo está levantado le rompe los chunks y todas las páginas
 * empiezan a tirar 500 con "Cannot find module ./vendor-chunks/...". Pasó tres
 * veces antes de que lo arreglara acá.
 *
 * La variable de entorno se setea en este archivo y no en el script de
 * package.json porque `VAR=x comando` es sintaxis de shell POSIX, y npm en
 * Windows ejecuta por cmd.exe.
 */

import { spawnSync } from "node:child_process";

const win = process.platform === "win32";

/**
 * Corre un paso y corta la verificación si falla.
 *
 * `npx` en Windows es un .cmd y sólo se resuelve pasando por el shell; `node`
 * es un ejecutable de verdad, y con shell su ruta se parte al primer espacio de
 * "C:\Program Files". De ahí el condicional.
 */
function paso(nombre, cmd, args, env) {
  process.stdout.write(`\n▸ ${nombre}\n`);

  const r = spawnSync(cmd, args, {
    encoding: "utf8",
    shell: win && cmd === "npx",
    env: { ...process.env, ...env },
  });

  const salida = ((r.stdout ?? "") + (r.stderr ?? "")).trim();
  if (salida) console.log(salida.split("\n").slice(-16).join("\n"));

  if (r.status !== 0) {
    console.error(`\n✗ Falló en: ${nombre}`);
    process.exit(r.status ?? 1);
  }
}

// next-env.d.ts no está versionado: lo genera Next, y declara entre otras cosas
// los imports de imágenes. En un clon recién hecho no existe, y sin él tsc falla
// con "Cannot find module ...png". `next typegen` lo crea sin buildear.
paso("Tipos de Next", "npx", ["next", "typegen"]);
paso("Tipos", "npx", ["tsc", "--noEmit"]);
paso("Tests", "npx", ["tsx", "tests/loyalty.test.ts"]);
paso("Firma de Mercado Pago", "npx", ["tsx", "tests/mercadopago.test.ts"]);
paso("Contraste de colores", "npx", ["tsx", "tests/colores.test.ts"]);

// Como subproceso y no importado: sql-check.mjs termina con process.exit(), así
// que importarlo mataba esta verificación antes de llegar al build.
paso("SQL", process.execPath, ["scripts/sql-check.mjs"]);

paso("Build de producción", "npx", ["next", "build"], { NEXT_DIST_DIR: ".next-verify" });

console.log("\n✓ Todo verde: tipos, tests, SQL y build de producción.");
