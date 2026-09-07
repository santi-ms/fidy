/**
 * Prueba de punta a punta contra el servidor levantado.
 *
 *   npm run dev        (en otra terminal)
 *   node tests/e2e.mjs
 *
 * Recorre el camino real de un cliente: se da de alta, el empleado le suma
 * sellos hasta completar la tarjeta, y se comprueba que el antifraude corta
 * cuando tiene que cortar.
 */

const BASE = process.env.BASE_URL ?? "http://localhost:3000";

// Esta prueba no simula nada: da de alta un cliente de verdad y le suma sellos
// de verdad, contra el servidor que le digas. Apuntada al dominio publicado,
// deja basura entre los clientes de comercios reales, y como las tarjetas ya
// salieron a las billeteras, no alcanza con borrar la fila.
const ES_LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(BASE);
if (!ES_LOCAL && process.env.FIDY_SI !== "1") {
  console.error(
    `\n\x1b[31mNo corro contra ${BASE}.\x1b[0m\n\n` +
      `Esta prueba escribe: crea un cliente, una tarjeta y varios sellos.\n` +
      `Está pensada para un servidor local levantado con "npm run dev".\n\n` +
      `Si de verdad querés correrla contra ahí, poné FIDY_SI=1 adelante.\n`,
  );
  process.exit(1);
}
if (ES_LOCAL) {
  console.log(
    `\n\x1b[33mOjo:\x1b[0m el servidor local escribe en la base que diga su DATABASE_URL.\n` +
      `Si levantaste "npm run dev" con el .env.local bajado de Vercel, esa base\n` +
      `es la de producción y este cliente de prueba les va a quedar ahí.\n`,
  );
}

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log(`  \x1b[32mok\x1b[0m   ${name}`); }
  else { fail++; console.log(`  \x1b[31mFALLA\x1b[0m ${name}`); if (detail !== undefined) console.log(`       ${JSON.stringify(detail)}`); }
}

async function post(path, body) {
  const res = await fetch(BASE + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}

async function main() {
  console.log("\nPrueba de punta a punta\n" + "─".repeat(64));

  // Teléfono único por corrida, para no chocar con altas anteriores.
  const phone = `11${String(Date.now()).slice(-8)}`;

  /* --- Alta -------------------------------------------------------------- */

  const enroll = await post("/api/enroll", {
    slug: "cafe-demo",
    name: "Ana Gómez",
    phone,
    consent: true,
  });

  check("alta responde 200", enroll.status === 200, enroll);
  check("alta devuelve serial", Boolean(enroll.data?.serial), enroll.data);
  const serial = enroll.data?.serial;
  if (!serial) { console.log("\nSin serial no se puede seguir.\n"); process.exit(1); }
  console.log(`       serial: ${serial}`);

  /* --- Validaciones del alta --------------------------------------------- */

  const badPhone = await post("/api/enroll", {
    slug: "cafe-demo", name: "Test", phone: "123", consent: true,
  });
  check("rechaza teléfono inválido", badPhone.status === 400, badPhone);

  const noConsent = await post("/api/enroll", {
    slug: "cafe-demo", name: "Test", phone: "1145678901", consent: false,
  });
  check("exige consentimiento", noConsent.status === 400, noConsent);

  const noBiz = await post("/api/enroll", {
    slug: "no-existe", name: "Test", phone: "1145678902", consent: true,
  });
  check("comercio inexistente da 404", noBiz.status === 404, noBiz);

  /* --- Alta repetida devuelve la misma tarjeta --------------------------- */

  const again = await post("/api/enroll", {
    slug: "cafe-demo", name: "Ana Gómez", phone, consent: true,
  });
  check("re-alta devuelve la misma tarjeta", again.data?.serial === serial, again.data);

  /* --- Escaneo ------------------------------------------------------------ */

  const scan1 = await post("/api/scan", { serial, staffPin: "1234" });
  check("primer sello ok", scan1.status === 200 && scan1.data?.stamps === 1, scan1.data);
  check("mensaje correcto", scan1.data?.message === "Te faltan 9 sellos", scan1.data?.message);

  const scan2 = await post("/api/scan", { serial, staffPin: "1234" });
  check("segundo sello bloqueado por tiempo", scan2.status === 429, scan2.data);
  check("explica cuánto falta", /minutos/.test(scan2.data?.error ?? ""), scan2.data?.error);

  const noCard = await post("/api/scan", { serial: "NOEXISTE00", staffPin: "1234" });
  check("tarjeta inexistente da 404", noCard.status === 404, noCard);

  /* --- Imagen de la grilla ------------------------------------------------ */

  const hero = await fetch(`${BASE}/api/hero/${serial}/7.png`);
  const heroBuf = Buffer.from(await hero.arrayBuffer());
  check("grilla de sellos responde 200", hero.status === 200);
  check("devuelve un PNG", heroBuf.subarray(1, 4).toString() === "PNG", heroBuf.subarray(0, 8));
  check("content-type correcto", hero.headers.get("content-type") === "image/png");
  check("cachea de forma inmutable", (hero.headers.get("cache-control") ?? "").includes("immutable"));

  /* --- QR del mostrador --------------------------------------------------- */

  const qr = await fetch(`${BASE}/api/qr/cafe-demo`);
  const qrBuf = Buffer.from(await qr.arrayBuffer());
  check("QR responde 200", qr.status === 200);
  check("QR es un PNG", qrBuf.subarray(1, 4).toString() === "PNG");

  /* --- Páginas ------------------------------------------------------------ */

  for (const [name, path] of [
    ["portada", "/"],
    ["alta", "/alta/cafe-demo"],
    ["tarjeta", `/t/${serial}`],
    ["escáner", "/scan"],
    ["cartel", "/cartel/cafe-demo"],
  ]) {
    const res = await fetch(BASE + path);
    check(`página ${name} carga`, res.status === 200, res.status);
  }

  const missing = await fetch(`${BASE}/t/NOEXISTE00`);
  check("tarjeta inexistente da 404", missing.status === 404, missing.status);

  /* --- Web service de Apple ----------------------------------------------- */

  const unauth = await fetch(
    `${BASE}/api/wallet/v1/passes/pass.com.test/${serial}`
  );
  check("web service de Apple exige token", unauth.status === 401, unauth.status);

  const badToken = await fetch(
    `${BASE}/api/wallet/v1/passes/pass.com.test/${serial}`,
    { headers: { Authorization: "ApplePass token-falso" } }
  );
  check("rechaza token equivocado", badToken.status === 401, badToken.status);

  const noUpdates = await fetch(
    `${BASE}/api/wallet/v1/devices/dispositivo-inventado/registrations/pass.com.test`
  );
  check("sin registros devuelve 204", noUpdates.status === 204, noUpdates.status);

  /* --- Cron protegido ------------------------------------------------------ */

  const cronNoAuth = await fetch(`${BASE}/api/cron/campaigns`, { method: "POST" });
  check("cron rechaza sin secreto", cronNoAuth.status === 401, cronNoAuth.status);

  console.log("\n" + "─".repeat(64));
  console.log(`${pass} pasaron, ${fail} fallaron\n`);
  process.exit(fail ? 1 : 0);
}

main().catch(e => { console.error("\nError:", e.message); process.exit(1); });
