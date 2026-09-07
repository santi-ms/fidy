/**
 * Carga de variables de entorno para los scripts de línea de comandos.
 *
 * Next.js lee `.env.local` solo. Los scripts sueltos no pasan por Next, así que
 * hay que cargarlo a mano, y en el mismo orden que usa Next para que un valor
 * no signifique una cosa en la app y otra en un script.
 */

import { config } from "dotenv";
import { existsSync } from "node:fs";

for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) config({ path: file, quiet: true });
}
