/**
 * La portada como se ve en un celular.
 *
 *   npx tsx scripts/celular.ts            contra producción
 *   CAPTURAS_BASE=http://localhost:3000 npx tsx scripts/celular.ts
 *
 * Saca la página entera a 375px de ancho y la corta en pantallas del alto de
 * un iPhone, numeradas. Existe porque revisar una portada midiendo el CSS
 * encuentra lo que está corrido y no encuentra lo que está feo, y las dos
 * cosas hay que mirarlas.
 */

import puppeteer from "puppeteer-core";
import { mkdirSync, existsSync } from "node:fs";
import sharp from "sharp";

const BASE = process.env.CAPTURAS_BASE ?? "https://fidy.com.ar";
/*
 * Carpeta nueva en cada corrida.
 *
 * Escribiendo siempre en la misma, una corrida que produce menos pantallas que
 * la anterior deja archivos viejos mezclados con los nuevos, y uno los lee
 * creyendo que son de ahora. Me pasó dos veces: reporté un bug que ya estaba
 * arreglado y una sección que ya no existía.
 */
const SALIDA =
  "C:/Users/santi/AppData/Local/Temp/claude/C--Users-santi-Desktop-FIDELIZACION/344de5fb-114a-4fe1-9bc2-fbaf7b5a98c6/scratchpad/celular-" +
  new Date().toISOString().slice(11, 19).replace(/:/g, "");

/** Chrome del sistema. Puppeteer-core no trae navegador propio. */
const CHROME = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
].find((p) => existsSync(p));

const ANCHO = Number(process.env.ANCHO ?? 375);
const ALTO = 812;

async function main() {
  if (!CHROME) throw new Error("No encontré Chrome instalado.");
  mkdirSync(SALIDA, { recursive: true });

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    // Perfil propio: sin esto choca con el Chrome que el usuario tenga abierto.
    userDataDir: `${SALIDA}/../chrome-perfil`,
    args: ["--no-sandbox", "--hide-scrollbars"],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: ANCHO, height: ALTO, deviceScaleFactor: 2, isMobile: true });
    await page.goto(BASE, { waitUntil: "networkidle2", timeout: 60_000 });

    // El portal de errores de Next no es parte de la página.
    await page.evaluate(() => {
      document.querySelectorAll("nextjs-portal").forEach((n) => n.remove());
    });

    /*
     * Recorrer la página antes de capturar.
     *
     * Las imágenes de abajo son `loading="lazy"`: el navegador no las baja
     * hasta que se acercan a la pantalla. Un `fullPage` sin recorrer primero
     * las fotografía vacías, y uno mira la captura y cree que la página está
     * rota. Me pasó con la tarjeta del paso 3.
     */
    await page.evaluate(async () => {
      const paso = window.innerHeight;
      for (let y = 0; y < document.body.scrollHeight; y += paso) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 120));
      }
      window.scrollTo(0, 0);
      await Promise.all(
        [...document.images].filter((i) => !i.complete).map(
          (i) => new Promise((r) => { i.onload = i.onerror = r; })
        )
      );
    });
    await new Promise((r) => setTimeout(r, 600));

    const completa = (await page.screenshot({ fullPage: true, type: "png" })) as Buffer;
    const meta = await sharp(completa).metadata();
    const alto = meta.height ?? 0;
    const escala = 2;
    const pantalla = ALTO * escala;
    const cuantas = Math.ceil(alto / pantalla);

    console.log(`página: ${meta.width}x${alto} (${cuantas} pantallas de celular)\n`);

    for (let i = 0; i < cuantas; i++) {
      const top = i * pantalla;
      const h = Math.min(pantalla, alto - top);
      await sharp(completa)
        .extract({ left: 0, top, width: meta.width ?? ANCHO * escala, height: h })
        .resize(ANCHO)
        .png()
        .toFile(`${SALIDA}/${String(i + 1).padStart(2, "0")}.png`);
      console.log(`  ${String(i + 1).padStart(2, "0")}.png`);
    }
    console.log(`\nEn ${SALIDA}`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
