import "./_env";
import { neon } from "@neondatabase/serverless";
import { writeFileSync } from "node:fs";

async function main() {
  const sql = neon(process.env.DATABASE_URL!);
  const [b] = (await sql`select panel_token, slug from businesses where slug='cafe-rivadavia'`) as Array<{ panel_token: string; slug: string }>;

  const r = await fetch(`http://localhost:3000/api/panel/${b.panel_token}/clientes.csv`);
  const buf = Buffer.from(await r.arrayBuffer());

  console.log("  HTTP        ", r.status);
  console.log("  tipo        ", r.headers.get("content-type"));
  console.log("  descarga    ", r.headers.get("content-disposition"));
  console.log("  caché       ", r.headers.get("cache-control"));
  console.log("  BOM UTF-8   ", buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf ? "sí ✓" : "NO ✗");

  const txt = buf.toString("utf8").replace(/^\uFEFF/, "");
  const lineas = txt.split("\r\n").filter(Boolean);
  console.log("  filas       ", lineas.length - 1, "(más el encabezado)");
  console.log("  CRLF        ", txt.includes("\r\n") ? "sí ✓" : "NO ✗");
  console.log("  separador ; ", lineas[0].includes(";") ? "sí ✓" : "NO ✗");
  console.log("\n  encabezado:\n   ", lineas[0]);
  console.log("\n  primera fila:\n   ", lineas[1]);
  console.log("\n  acentos     ", /[áéíóúñÁÉÍÓÚÑ]/.test(txt) ? "presentes ✓" : "(ninguno en esta muestra)");

  // Que el token de otro comercio no sirva.
  const mal = await fetch("http://localhost:3000/api/panel/token-que-no-existe/clientes.csv");
  console.log("  token falso ", mal.status, mal.status === 404 ? "✓" : "✗ DEBERÍA SER 404");

  writeFileSync("tmp/clientes.csv", buf);
}
main().catch((e) => { console.error("falló:", e.message); process.exit(1); });
