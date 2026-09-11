/**
 * Prueba del escáner con una cámara falsa.
 *
 *   npm run build && npx next start -p 3011     (en otra terminal)
 *   node tests/escaner.mjs
 *
 * El detector de códigos del navegador y la cámara se reemplazan por un stub
 * que "ve" el código que le digamos, y /api/scan se contesta acá sin tocar la
 * base. Lo que se mide es cuántas veces el escáner MANDA, que es lo que rompía:
 * el mismo QR delante de la cámara se volvía a mandar cada 2,5 segundos, y eso
 * tapaba el "Listo" con un rojo y, en programas con monto, mandaba el monto a
 * medio tipear.
 *
 * Necesita Chrome (CHROME_PATH si no está en el lugar de siempre) y un
 * servidor levantado (BASE_URL, o el 3011). No corre con `npm test` por eso.
 */
import puppeteer from "puppeteer-core";

const BASE = process.env.BASE_URL ?? "http://localhost:3011";
const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();

// Cámara y detector falsos, instalados antes de que cargue la página.
await page.evaluateOnNewDocument(() => {
  window.__codigo = null;
  // En headless el video no llega a reproducir el stream de un canvas; lo que se prueba es el bucle, no el video.
  Object.defineProperty(HTMLMediaElement.prototype, 'readyState', { get: () => 4 });
  window.BarcodeDetector = class {
    async detect() {
      return window.__codigo ? [{ rawValue: window.__codigo }] : [];
    }
  };
  navigator.mediaDevices.getUserMedia = async () => {
    const c = document.createElement("canvas");
    c.width = 64; c.height = 48;
    const ctx = c.getContext("2d");
    setInterval(() => { ctx.fillStyle = "#" + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0"); ctx.fillRect(0, 0, 64, 48); }, 50);
    return c.captureStream(30);
  };
});

// /api/scan contestado acá.
const pedidos = [];
await page.setRequestInterception(true);
page.on("request", (req) => {
  if (!req.url().endsWith("/api/scan")) return req.continue();
  const body = JSON.parse(req.postData() || "{}");
  pedidos.push(body);
  const n = pedidos.filter((p) => p.serial === body.serial).length;
  let json;
  if (body.serial === "NET" && n === 1) {
    // El wifi se corta después de que el servidor procesó: el teléfono no recibe respuesta.
    return req.abort("connectionreset");
  }
  if (body.serial === "PTS" && body.amount === undefined) {
    json = { ok: false, error: "Decinos cuánto compró.", reason: "falta_monto" };
  } else if (n === 1 || body.serial === "PTS" || body.serial === "NET") {
    json = { ok: true, message: "Sumó un sello", rewardEarned: false, customer: "Cliente " + body.serial, business: "Café Prueba", stamps: 3, stampsRequired: 10 };
  } else {
    json = { ok: false, error: "Esta tarjeta ya sumó hace poco. Podés volver a sellarla en 29 minutos.", reason: "too_soon" };
  }
  req.respond({ status: 200, contentType: "application/json", body: JSON.stringify(json) });
});

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const ver = async () => page.evaluate(() => {
  const cards = [...document.querySelectorAll('[role=status]')].map((e) => e.textContent.trim().replace(/\s+/g, " "));
  return { cards, manual: document.querySelector("#serial")?.value ?? "", amount: document.querySelector("#amount")?.value ?? "" };
});
let fallas = 0;
const esperar = (cond, msg) => { if (cond) console.log("  OK  " + msg); else { fallas++; console.log("  FALLA " + msg); } };

await page.goto(`${BASE}/scan`, { waitUntil: "load" });
await page.waitForSelector("button.btn.btn-block", { timeout: 20000 });
await page.click("button.btn.btn-block"); // Abrir cámara
await dormir(600);

console.log("\nA. El mismo QR queda delante de la cámara 4 segundos");
await page.evaluate(() => { window.__codigo = "ABC"; });
await dormir(4000);
let v = await ver();
esperar(pedidos.length === 1, `se mandó UNA vez (fueron ${pedidos.length})`);
esperar(v.cards.some((c) => c.startsWith("Listo")), `el verde "Listo" está en pantalla`);
esperar(!v.cards.some((c) => /hace poco/.test(c)), `no hay cartel rojo de "ya sumó hace poco"`);

console.log("\nB. El cliente guarda el teléfono y lo vuelve a mostrar a los 3 s");
await page.evaluate(() => { window.__codigo = null; });
await dormir(3000);
await page.evaluate(() => { window.__codigo = "ABC"; });
await dormir(1500);
v = await ver();
esperar(pedidos.length === 2, `se volvió a mandar (fueron ${pedidos.length})`);
esperar(v.cards.some((c) => c.startsWith("Listo")), `el verde sigue`);
esperar(v.cards.some((c) => /Ya lo sumaste recién/.test(c)), `dice en gris "Ya lo sumaste recién"`);
esperar(!v.cards.some((c) => /hace poco/.test(c)), `sin cartel rojo`);

console.log("\nC. Aparece otro cliente");
await page.evaluate(() => { window.__codigo = "XYZ"; });
await dormir(1500);
v = await ver();
esperar(pedidos.length === 3 && pedidos[2].serial === "XYZ", `se mandó enseguida el nuevo (${pedidos.length} pedidos)`);
esperar(v.cards.some((c) => /Cliente XYZ/.test(c)), `muestra al cliente nuevo`);

console.log("\nD. Programa de puntos: pide el monto y el empleado tipea 4500 con el QR delante");
await page.evaluate(() => { window.__codigo = "PTS"; });
await dormir(1500);
v = await ver();
esperar(pedidos.length === 4, `pidió el monto una vez (${pedidos.length} pedidos)`);
esperar(v.manual === "PTS", `el código quedó en el campo para poder apretar Sumar (campo: "${v.manual}")`);
await page.type("#amount", "4500", { delay: 400 }); // tipeo lento, con el QR todavía en cuadro
await dormir(3000);
esperar(pedidos.length === 4, `NO se mandó solo con el monto a medias (${pedidos.length} pedidos)`);
await page.click("button[type=submit]");
await dormir(1200);
const ultimo = pedidos[pedidos.length - 1];
esperar(pedidos.length === 5 && ultimo.serial === "PTS" && ultimo.amount === 4500, `con "Sumar" salió el monto completo: ${JSON.stringify(ultimo)}`);

console.log("\nE. Cada venta lleva un número; el reintento por corte de conexión lleva EL MISMO");
esperar(pedidos.every((p) => typeof p.operacion === "string" && p.operacion.length >= 8), `todos los pedidos llevan número de operación`);
esperar(pedidos[0].operacion !== pedidos[2].operacion, `ABC y XYZ llevan números distintos`);
esperar(pedidos[3].operacion === pedidos[4].operacion, `el PTS que pidió monto y el PTS con "Sumar" llevan el mismo (es la misma venta)`);
await page.evaluate(() => { window.__codigo = "NET"; });
await dormir(1500);
v = await ver();
esperar(pedidos.length === 6 && v.cards.some((c) => /Sin conexión/.test(c)), `se cortó y la pantalla dice "Sin conexión" (${pedidos.length} pedidos)`);
esperar(v.manual === "NET", `el código quedó en el campo para reintentar`);
await page.click("button[type=submit]");
await dormir(1200);
v = await ver();
esperar(pedidos.length === 7 && pedidos[5].operacion === pedidos[6].operacion, `el reintento salió con el MISMO número: ${pedidos[6]?.operacion?.slice(0, 8)}…`);
esperar(v.cards.some((c) => /Cliente NET/.test(c)), `y ahora sí muestra "Listo"`);

await browser.close();
console.log(fallas ? `\n${fallas} fallas` : "\nTodo bien");
process.exit(fallas ? 1 : 0);
