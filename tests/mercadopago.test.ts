/**
 * La firma de los webhooks de Mercado Pago.
 *
 * Es la única defensa que tiene `/api/webhooks/mercadopago`. Si esto se rompe,
 * la dirección se convierte en un formulario público donde cualquiera manda
 * "este comercio pagó hasta 2030" y nadie se entera nunca.
 *
 * Por eso las pruebas no comprueban que una firma buena pase —eso es lo fácil—
 * sino que las malas NO pasen: firma cambiada, secreto distinto, marca de
 * tiempo vieja, cabecera ausente, y el caso que más asusta, que es no tener
 * secreto configurado.
 */

import { createHmac } from "node:crypto";
import { firmaValida } from "../src/lib/mercadopago";

let pass = 0,
  fail = 0;

function ok(name: string, cond: boolean, got?: unknown) {
  if (cond) pass++;
  else {
    fail++;
    console.log("  FALLO:", name, got === undefined ? "" : JSON.stringify(got));
  }
}

const SECRETO = "un-secreto-de-prueba-1234567890";
const REQUEST_ID = "abc-123-def";
const DATA_ID = "999999999";

/** Arma una notificación como la manda Mercado Pago. */
function notificacion(opts: {
  secreto?: string;
  ts?: number;
  dataId?: string;
  requestId?: string;
  v1?: string;
  sinFirma?: boolean;
}) {
  const ts = String(opts.ts ?? Math.floor(Date.now() / 1000));
  const dataId = opts.dataId ?? DATA_ID;
  const requestId = opts.requestId ?? REQUEST_ID;

  const manifiesto = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`;
  const v1 =
    opts.v1 ?? createHmac("sha256", opts.secreto ?? SECRETO).update(manifiesto).digest("hex");

  const url = new URL(
    `https://fidy.com.ar/api/webhooks/mercadopago?type=subscription_preapproval&data.id=${dataId}`
  );

  const headers = new Headers({ "x-request-id": requestId });
  if (!opts.sinFirma) headers.set("x-signature", `ts=${ts},v1=${v1}`);

  return { req: new Request(url, { method: "POST", headers }), url };
}

process.env.MP_WEBHOOK_SECRET = SECRETO;

// --- lo que tiene que pasar ---
{
  const { req, url } = notificacion({});
  ok("firma correcta pasa", firmaValida(req, url) === true);
}

// El id alfanumérico va en minúsculas en el manifiesto. Es el detalle que
// hace fallar la validación en silencio si se pasa por alto.
{
  const { req, url } = notificacion({ dataId: "AbC123XyZ" });
  ok("id alfanumérico en minúsculas", firmaValida(req, url) === true);
}

// --- lo que NO tiene que pasar ---
{
  const { req, url } = notificacion({ secreto: "otro-secreto-distinto" });
  ok("otro secreto no pasa", firmaValida(req, url) === false);
}

{
  const { req, url } = notificacion({ v1: "0".repeat(64) });
  ok("firma inventada no pasa", firmaValida(req, url) === false);
}

{
  // Una firma buena de hace dos horas: alguien guardó una notificación real y
  // la reenvía para que le vuelvan a acreditar el mes.
  const { req, url } = notificacion({ ts: Math.floor(Date.now() / 1000) - 7200 });
  ok("firma vieja no pasa (repetición)", firmaValida(req, url) === false);
}

{
  const { req, url } = notificacion({ sinFirma: true });
  ok("sin cabecera de firma no pasa", firmaValida(req, url) === false);
}

{
  // Mismo hash, pero calculado con OTRO request-id: es una firma legítima de
  // una notificación distinta, reusada acá.
  const { req } = notificacion({ requestId: "otro-request-id" });
  const urlDistinta = new URL(
    "https://fidy.com.ar/api/webhooks/mercadopago?type=subscription_preapproval&data.id=111"
  );
  ok("firma de otra notificación no pasa", firmaValida(req, urlDistinta) === false);
}

{
  // El peor caso posible: nadie cargó el secreto en producción. Tiene que
  // rechazar TODO, no dejar pasar todo.
  const guardado = process.env.MP_WEBHOOK_SECRET;
  delete process.env.MP_WEBHOOK_SECRET;
  const { req, url } = notificacion({});
  ok("sin secreto configurado rechaza todo", firmaValida(req, url) === false);
  process.env.MP_WEBHOOK_SECRET = guardado;
}

console.log(`\n${pass} pasaron, ${fail} fallaron`);
if (fail > 0) process.exit(1);
