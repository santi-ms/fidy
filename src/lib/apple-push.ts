/**
 * Notificaciones a Apple Wallet vía APNs.
 *
 * Cuatro cosas que casi todos los tutoriales tienen mal:
 *
 * 1. **El payload va vacío: `{}`.** No lleva `aps`, ni `content-available`.
 *    Cualquier otra cosa devuelve un error de deserialización. El push acá es
 *    solo un golpecito en el hombro: el dispositivo se entera de que algo
 *    cambió y después llama a nuestro web service a buscar la tarjeta nueva.
 *
 * 2. **El topic es el passTypeIdentifier**, no el bundle ID de una app.
 *
 * 3. **Solo funciona el entorno de producción.** El sandbox de APNs acepta la
 *    petición, responde 200 y no entrega nada. No existe un sandbox de Wallet.
 *
 * 4. **Se autentica con el mismo certificado que firma las tarjetas.** Cuando
 *    ese certificado vence, se cae la firma Y el push al mismo tiempo. Poné una
 *    alarma treinta días antes.
 *
 * Usamos `node:http2` del core en vez de una librería: las de APNs están
 * pensadas para un proceso largo con un pool de conexiones, un modelo que en
 * funciones serverless juega en contra.
 */

import http2 from "node:http2";
import { serverEnv } from "./env";
import { pushTokensFor, pushTokensDelPrograma, deletePushTokens } from "./db";

const APNS_HOST = "https://api.push.apple.com";

export interface PushResult {
  sent: number;
  failed: number;
  /** Tokens que APNs rechazó por inválidos. Hay que borrarlos. */
  dead: string[];
}

/**
 * Avisa a todos los dispositivos que tienen guardada una tarjeta.
 * Abre una sola conexión para todos los tokens.
 */
export async function pushToDevices(tokens: string[]): Promise<PushResult> {
  const result: PushResult = { sent: 0, failed: 0, dead: [] };
  if (tokens.length === 0) return result;

  const session = http2.connect(APNS_HOST, {
    cert: serverEnv.appleCertPem,
    key: serverEnv.appleKeyPem,
    passphrase: serverEnv.appleKeyPassphrase || undefined,
  });

  const connectionError = new Promise<never>((_, reject) => {
    session.once("error", reject);
  });

  try {
    await Promise.race([
      new Promise<void>((resolve) => session.once("connect", () => resolve())),
      connectionError,
    ]);

    await Promise.all(
      tokens.map((token) =>
        Promise.race([sendOne(session, token, result), connectionError]).catch((err) => {
          result.failed++;
          console.error("[apns] error enviando:", (err as Error).message);
        })
      )
    );
  } finally {
    session.close();
  }

  return result;
}

function sendOne(
  session: http2.ClientHttp2Session,
  token: string,
  result: PushResult
): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = session.request({
      ":method": "POST",
      ":path": `/3/device/${token}`,
      "apns-topic": serverEnv.applePassTypeId,
      "apns-push-type": "background",
      "apns-priority": "5",
      "content-type": "application/json",
    });

    let status = 0;
    let body = "";

    req.setEncoding("utf8");
    req.on("response", (headers) => {
      status = Number(headers[":status"] ?? 0);
    });
    req.on("data", (chunk: string) => {
      body += chunk;
    });
    req.on("end", () => {
      if (status === 200) {
        result.sent++;
      } else {
        result.failed++;
        // 410 = el dispositivo ya no tiene la tarjeta. 400 con BadDeviceToken
        // = el token nunca fue válido. En los dos casos, se borra.
        if (status === 410 || body.includes("BadDeviceToken")) {
          result.dead.push(token);
        } else {
          console.error(`[apns] ${status}: ${body}`);
        }
      }
      resolve();
    });
    req.on("error", reject);

    // El payload vacío es el punto: no lleva datos, solo despierta al aparato.
    req.end("{}");
  });
}

/**
 * Notifica a los dueños de una tarjeta y limpia los tokens muertos.
 */
export async function pushCardUpdate(serial: string): Promise<PushResult> {
  const tokens = await pushTokensFor(serial);
  if (tokens.length === 0) return { sent: 0, failed: 0, dead: [] };

  const result = await pushToDevices(tokens);

  if (result.dead.length) {
    await deletePushTokens(result.dead);
  }

  return result;
}

/**
 * Despierta a todos los iPhone que tienen una tarjeta del programa.
 *
 * Para cuando cambia algo que está en todas las tarjetas a la vez —el premio,
 * los sellos, el logo, el color, el nombre— y no tiene sentido ir tarjeta por
 * tarjeta: una consulta trae todos los tokens y una sola conexión a APNs los
 * manda. Hay que haber llamado antes a `marcarPasesCambiados`, si no el
 * teléfono se despierta para nada.
 */
export async function pushProgramUpdate(programId: string): Promise<PushResult> {
  const tokens = await pushTokensDelPrograma(programId);
  if (tokens.length === 0) return { sent: 0, failed: 0, dead: [] };

  const result = await pushToDevices(tokens);

  if (result.dead.length) {
    await deletePushTokens(result.dead);
  }

  return result;
}
