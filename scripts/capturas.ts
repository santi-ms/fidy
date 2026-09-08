/**
 * Capturas reales del producto para la portada.
 *
 * La portada tenía teléfonos y tarjetas dibujados con CSS, y eso es
 * exactamente lo que hace que una página parezca inventada. Loopy Loyalty, que
 * es el líder mundial de este mismo producto, arma todo su hero con recortes
 * del panel de verdad y números de verdad. Esto genera esos recortes.
 *
 *   npx tsx --env-file=.env.local scripts/capturas.ts
 *
 * Usa el Chrome que ya está instalado en la máquina en vez de bajarse uno
 * propio, así el script pesa unos pocos megas y no 300.
 */

import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { randomBytes, createHash } from "node:crypto";
import puppeteer, { type Browser, type Page } from "puppeteer-core";
import { neon } from "@neondatabase/serverless";

const BASE = process.env.CAPTURAS_BASE ?? "https://fidy.com.ar";
const OUT = join(process.cwd(), "public", "capturas");

/**
 * La cookie de sesión del panel, que se le pone a cada pestaña.
 *
 * Módulo y no parámetro porque `shot` se llama quince veces y sólo tres
 * necesitan sesión: pasarla por argumento en todas ensuciaba las doce que no.
 */
let galleta: {
  name: string;
  value: string;
  domain: string;
  path: string;
  secure: boolean;
} | null = null;

const CHROMES = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
];

function chromePath(): string {
  const found = CHROMES.find((p) => existsSync(p));
  if (!found) throw new Error("No encontré Chrome ni Edge instalados.");
  return found;
}

/** Espera a que las fuentes estén listas: si no, sale todo en Times New Roman. */
async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready);

  // El indicador de desarrollo de Next es un círculo negro fijo abajo a la
  // izquierda, y aparece en TODAS las capturas si no se lo saca. Vive dentro de
  // un <nextjs-portal>, así que no alcanza con ocultarlo por CSS desde la hoja
  // de estilos de la página.
  await page.evaluate(() => {
    document.querySelectorAll("nextjs-portal").forEach((el) => el.remove());
    const s = document.createElement("style");
    s.textContent =
      "nextjs-portal,[data-nextjs-toast],#__next-build-watcher{display:none!important}";
    document.head.appendChild(s);
  });

  await new Promise((r) => setTimeout(r, 600));
}

async function shot(
  browser: Browser,
  name: string,
  url: string,
  opts: {
    width: number;
    height: number;
    mobile?: boolean;
    /** Recorta a este selector en vez de tomar la ventana entera. */
    clip?: string;
    fullPage?: boolean;
    /**
     * Deja la pantalla en el estado que hay que fotografiar antes de disparar.
     * Sin esto los formularios salen vacíos y con el botón principal en gris,
     * porque está `disabled` hasta que hay datos: la captura muestra el
     * producto apagado justo donde tiene que mostrarlo andando.
     */
    prep?: (page: Page) => Promise<void>;
  }
) {
  const page = await browser.newPage();
  await page.setViewport({
    width: opts.width,
    height: opts.height,
    deviceScaleFactor: 2,
    isMobile: opts.mobile ?? false,
    hasTouch: opts.mobile ?? false,
  });

  if (galleta) await page.setCookie(galleta);

  await page.goto(url, { waitUntil: "networkidle0", timeout: 45_000 });

  // Que la sesión no haya servido no puede pasar en silencio. Las pantallas de
  // login también tienen un <main>, así que el recorte encuentra algo y guarda
  // una foto del formulario con el nombre del panel, encima de la buena.
  const donde = page.url();
  if (/\/panel\/(entrar|crear-acceso)/.test(donde)) {
    throw new Error(
      `El panel me mandó a ${donde}. La sesión no sirvió, y sin eso las capturas ` +
        `salen del formulario de login. No escribí ningún archivo.`,
    );
  }

  await settle(page);

  if (opts.prep) {
    await opts.prep(page);
    await new Promise((r) => setTimeout(r, 350));
  }

  const file = join(OUT, `${name}.png`);

  if (opts.clip) {
    const el = await page.$(opts.clip);
    if (!el) throw new Error(`No encontré "${opts.clip}" en ${url}`);
    await el.screenshot({ path: file as `${string}.png` });
  } else {
    await page.screenshot({
      path: file as `${string}.png`,
      fullPage: opts.fullPage ?? false,
    });
  }

  console.log(`  ✓ ${name}.png`);
  await page.close();
}

async function main() {
  mkdirSync(OUT, { recursive: true });

  const sql = neon(process.env.DATABASE_URL!);
  // El comercio de exhibición va primero: tiene volumen creíble. Si no está
  // creado, se cae al primero que haya, que sirve para probar el script pero
  // muestra un negocio con siete clientes.
  const [negocio] = (await sql`
    select id, slug, panel_token from businesses
     order by (slug = 'cafe-rivadavia') desc, created_at
     limit 1
  `) as Array<{ id: string; slug: string; panel_token: string }>;

  if (!negocio) throw new Error("No hay ningún comercio cargado en la base.");

  // La tarjeta de vitrina: la única emitida en Google, que es la condición
  // para que aparezcan los DOS botones de billetera. Entre las emitidas, la de
  // más sellos, porque la grilla casi llena cuenta la historia sola.
  const [tarjeta] = (await sql`
    select serial from cards
     where google_object_id is not null
     order by stamps desc
     limit 1
  `) as Array<{ serial: string }>;

  // ?captura=1 enmascara los últimos dígitos de los teléfonos y esconde los
  // links de trabajo: esta pantalla termina publicada en la portada.
  const panel = `${BASE}/panel/${negocio.panel_token}?captura=1`;

  // El panel dejó de abrirse con el link solo, así que este script necesita una
  // sesión igual que una persona. Sin ella no fallaba: fotografiaba la pantalla
  // de login —que también tiene un <main>, así que el recorte encontraba algo—
  // y pisaba public/capturas/panel.png, que va publicada en la portada.
  //
  // La sesión se escribe directo en la tabla en vez de pasar por /entrar porque
  // este script no sabe la contraseña de nadie, y no queremos que la sepa. Dura
  // una hora y se borra al terminar.
  const sesion = randomBytes(32).toString("hex");
  await sql`
    insert into panel_sessions (business_id, token_hash, expires_at, user_agent)
    values (${negocio.id}, ${createHash("sha256").update(sesion).digest("hex")},
            now() + interval '1 hour', 'scripts/capturas.ts')
  `;
  galleta = {
    name: "fidy_panel",
    value: sesion,
    domain: new URL(BASE).hostname,
    path: "/",
    secure: BASE.startsWith("https"),
  };

  console.log(`Capturando ${BASE} …`);

  // userDataDir propio: si se reusa el perfil del Chrome que el usuario tiene
  // abierto, el proceso arranca y se cierra al instante sin decir por qué.
  const browser = await puppeteer.launch({
    executablePath: chromePath(),
    headless: true,
    userDataDir: join(process.cwd(), "tmp", "chrome-capturas"),
    args: [
      "--hide-scrollbars",
      "--force-color-profile=srgb",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
    ],
  });

  try {
    // El panel se recorta al <main>, que tiene un ancho máximo de 860: sin el
    // recorte la captura sale con medio desierto blanco a la derecha.
    const escritorio = { width: 1180, height: 920 } as const;

    await shot(browser, "panel", panel, { ...escritorio, clip: "main" });

    // Recortes sueltos para el collage del hero. Cada uno es un pedazo real
    // del panel, que es lo que le da peso a la imagen de arriba.
    await shot(browser, "panel-numeros", panel, { ...escritorio, clip: ".kpi-row" });

    // Una sola ficha, para el collage del hero. La fila entera reducida al
    // ancho de esa columna queda con las cifras a seis píxeles: ilegible, o
    // sea que no prueba nada.
    await shot(browser, "panel-activos", panel, {
      ...escritorio,
      clip: ".kpi-row .card:nth-child(2)",
    });
    await shot(browser, "panel-yendose", panel, {
      ...escritorio,
      clip: "[data-captura='yendose']",
    });
    await shot(browser, "movimientos", panel, {
      ...escritorio,
      clip: "[data-captura='movimientos']",
    });

    /* --- Pantallas de celular --------------------------------------------- */

    const celular = { width: 390, height: 844, mobile: true } as const;

    await shot(browser, "alta", `${BASE}/alta/${negocio.slug}`, {
      ...celular,
      clip: "main",
      prep: async (page) => {
        await page.type("#name", "Camila Duarte");
        await page.type("#phone", "376 554-3923");
        await page.click("#consent");
      },
    });

    await shot(browser, "escaneo", `${BASE}/scan`, {
      ...celular,
      clip: "main",
      prep: async (page) => {
        if (tarjeta) await page.type("#serial", tarjeta.serial);
        await page.type("#amount", "5200");
      },
    });

    if (tarjeta) {
      await shot(browser, "tarjeta", `${BASE}/t/${tarjeta.serial}`, {
        ...celular,
        clip: "main",
        // El link de guardado de Google se pide por fetch al abrir la página,
        // así que hay que esperar a que los dos botones existan.
        prep: async (page) => {
          await page
            .waitForFunction(() => document.querySelectorAll("[data-wallet]").length >= 2, {
              timeout: 15_000,
            })
            .catch(() => console.warn("    (aviso: no aparecieron los dos botones)"));
        },
      });
    }

    // El cartel se recorta a la hoja: arriba tiene una barra con "Imprimir" y
    // "Cambiar a A4" que es para el comerciante, no para la portada.
    await shot(browser, "cartel", `${BASE}/cartel/${negocio.slug}`, {
      width: 900,
      height: 1200,
      clip: ".sheet",
    });
  } finally {
    await browser.close();
    // La sesión de trabajo no tiene por qué sobrevivir al script. Va en el
    // finally para que también se borre cuando una captura falla.
    await sql`
      delete from panel_sessions
       where token_hash = ${createHash("sha256").update(sesion).digest("hex")}
    `;
  }

  console.log(`\nListo. Están en public/capturas/`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
