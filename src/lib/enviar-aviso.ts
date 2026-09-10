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
} from "./db";
import { hasGoogleWallet, hasAppleWallet } from "./env";
import * as google from "./google-wallet";
import { pushCardUpdate } from "./apple-push";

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

        const notificationId = await queueNotification({
          cardId: t.cardId,
          campaignId: t.campaignId,
          message: t.message,
        });

        try {
          if (hasGoogleWallet()) {
            await google.sendMessage(
              t.serial,
              t.header,
              t.message,
              `c-${t.kind}-${t.serial}-${new Date().toISOString().slice(0, 10)}`
            );
          }
          if (hasAppleWallet()) {
            // El orden importa: primero se escribe la frase en la tarjeta y
            // recién después se despierta el teléfono. Al revés, el iPhone
            // llega a buscar el pase antes de que haya cambiado nada y no
            // muestra ningún aviso.
            await setCardMessage(t.serial, t.message);
            await pushCardUpdate(t.serial);
          }

          await markNotification(notificationId, "sent");
          sent++;
        } catch (err) {
          await markNotification(notificationId, "failed", (err as Error).message);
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
