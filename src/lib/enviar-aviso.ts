/**
 * Mandar un aviso a la tarjeta de un cliente.
 *
 * Vive acá porque lo usan dos: el cron que corre las campañas automáticas todos
 * los días, y el panel cuando el comercio decide mandar uno a mano. Es la parte
 * delicada —el cupo de Google, el orden de los dos pasos de Apple, el registro
 * de lo enviado— y tenerla dos veces era pedir que una copia se olvidara del
 * cupo y le quemara las notificaciones a todos los clientes del local.
 */

import {
  countRecentNotifications,
  queueNotification,
  markNotification,
  setCardMessage,
  pushTokensFor,
  deletePushTokens,
} from "./db";
import { hasGoogleWallet, hasAppleWallet } from "./env";
import * as google from "./google-wallet";
import { pushToDevices } from "./apple-push";

/** De a diez, con una pausa: las dos billeteras tienen límites por minuto. */
const TANDA = 10;
const PAUSA_MS = 700;

export interface Aviso {
  cardId: string;
  serial: string;
  message: string;
  header: string;
  kind: string;
  campaignId: string;
  /**
   * El objeto de Google de esta tarjeta, si existe. Sin esto Google contesta
   * 404 al mensaje, y ese 404 se contaba como aviso fallido aunque la tarjeta
   * estuviera en un iPhone esperándolo.
   */
  googleObjectId: string | null;
}

export async function entregarAvisos(
  targets: Aviso[]
): Promise<{ sent: number; skipped: number; failed: number }> {
  let sent = 0;
  let skipped = 0;
  let failed = 0;

  // Sin ninguna billetera configurada no hay a dónde mandar nada. Salir acá
  // evita registrar envíos que nunca ocurrieron, que además consumirían el
  // cupo de tres notificaciones por tarjeta cada 24 horas sin que el cliente
  // reciba absolutamente nada.
  if (!hasGoogleWallet() && !hasAppleWallet()) {
    return { sent: 0, skipped: targets.length, failed: 0 };
  }

  for (let i = 0; i < targets.length; i += TANDA) {
    const batch = targets.slice(i, i + TANDA);

    await Promise.all(
      batch.map(async (t) => {
        // Tope de tres por tarjeta cada 24 horas: dejamos margen de uno para
        // los avisos de sello, que son los que el cliente realmente espera.
        const recent = await countRecentNotifications(t.cardId);
        if (recent >= 2) {
          skipped++;
          return;
        }

        /*
         * Por dónde se le puede llegar a esta tarjeta.
         *
         * Google: sólo si la tarjeta tiene objeto. Las de prueba y las que
         * fallaron al darse de alta no lo tienen, y mandarles el mensaje igual
         * daba un 404 que se anotaba como "falló", con lo cual un cliente con
         * iPhone que sí tenía la tarjeta se quedaba sin el aviso: el 404 de
         * Google saltaba antes de llegar a Apple.
         *
         * Apple: sólo si hay un iPhone registrado. Se mira antes de anotar
         * nada, porque una tarjeta sin billetera no es un aviso fallido, es un
         * aviso que no tiene a dónde ir.
         */
        const porGoogle = hasGoogleWallet() && Boolean(t.googleObjectId);
        const iphones = hasAppleWallet() ? await pushTokensFor(t.serial) : [];
        const porApple = iphones.length > 0;

        if (!porGoogle && !porApple) {
          skipped++;
          return;
        }

        const notificationId = await queueNotification({
          cardId: t.cardId,
          campaignId: t.campaignId,
          message: t.message,
        });

        // Cada billetera en su propio try: que falle una no puede impedir la
        // otra. Es la misma regla que ya tenía el sello (sync-card.ts) y acá
        // faltaba.
        const errores: string[] = [];
        let llego = false;

        if (porGoogle) {
          try {
            await google.sendMessage(
              t.serial,
              t.header,
              t.message,
              `c-${t.kind}-${t.serial}-${new Date().toISOString().slice(0, 10)}`
            );
            llego = true;
          } catch (err) {
            errores.push(`Google: ${(err as Error).message}`);
          }
        }

        if (porApple) {
          try {
            // El orden importa: primero se escribe la frase en la tarjeta y
            // recién después se despierta el teléfono. Al revés, el iPhone
            // llega a buscar el pase antes de que haya cambiado nada y no
            // muestra ningún aviso.
            await setCardMessage(t.serial, t.message);
            const push = await pushToDevices(iphones);
            if (push.dead.length) await deletePushTokens(push.dead);
            if (push.sent > 0) llego = true;
            else errores.push(`Apple: ${push.failed} envíos fallaron`);
          } catch (err) {
            errores.push(`Apple: ${(err as Error).message}`);
          }
        }

        if (llego) {
          await markNotification(notificationId, "sent");
          sent++;
        } else {
          await markNotification(notificationId, "failed", errores.join("; "));
          failed++;
        }
      })
    );

    if (i + TANDA < targets.length) {
      await new Promise((r) => setTimeout(r, PAUSA_MS));
    }
  }

  return { sent, skipped, failed };
}
