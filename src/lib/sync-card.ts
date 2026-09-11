/**
 * Propaga el estado de una tarjeta a las billeteras.
 *
 * Se llama después de guardar en la base, nunca antes: si la compra ocurrió, el
 * sello tiene que quedar registrado aunque Google o Apple estén caídos. Los
 * errores de sincronización se registran y no se propagan, porque el empleado
 * que está atendiendo no puede hacer nada con ellos y el cliente ya está
 * esperando en el mostrador.
 */

import {
  loadCardContext,
  setGoogleObjectId,
  queueNotification,
  markNotification,
  type CardContext,
  usadosDelMes,
} from "./db";
import { cardFace } from "./loyalty";
import { hasGoogleWallet, hasAppleWallet } from "./env";
import * as google from "./google-wallet";
import { pushCardUpdate } from "./apple-push";

export interface SyncResult {
  google: "ok" | "skip" | "error";
  apple: "ok" | "skip" | "error";
  errors: string[];
}

/**
 * Sincroniza una tarjeta con ambas plataformas.
 *
 * @param notify  Si dispara notificación en el celular del cliente. Poner en
 *                false para correcciones administrativas que no le interesan.
 * @param apple   En false, no toca Apple. Lo usa el refresco de un programa
 *                entero, que ya despertó a todos los iPhone de una sola vez y
 *                sólo necesita pasar por Google tarjeta por tarjeta.
 */
export async function syncCard(
  serialOrCtx: string | CardContext,
  opts: { notify?: boolean; message?: string; apple?: boolean } = {}
): Promise<SyncResult> {
  const ctx =
    typeof serialOrCtx === "string" ? await loadCardContext(serialOrCtx) : serialOrCtx;

  const result: SyncResult = { google: "skip", apple: "skip", errors: [] };
  if (!ctx) {
    result.errors.push("La tarjeta no existe.");
    return result;
  }

  const { card, program, business } = ctx;
  const face = cardFace(card, program, await usadosDelMes(program, card.id));
  const notify = opts.notify ?? true;

  /**
   * Los avisos de sello se registran igual que los de campaña.
   *
   * Google cuenta tres notificaciones por tarjeta cada 24 horas sumando TODO,
   * y el cron mira este registro para no pasarse. Si los sellos no quedaran
   * anotados, un cliente que compró tres veces en el día tendría el cupo
   * agotado, el cron creería que está libre, y la campaña se descartaría en
   * silencio del lado de Google mientras acá figura como enviada.
   */
  let notificationId: string | null = null;
  if (notify && opts.message) {
    try {
      notificationId = await queueNotification({
        cardId: card.id,
        message: opts.message,
      });
    } catch (err) {
      // Que falle el registro no puede impedir el aviso: es contabilidad.
      console.error("[sync] no se pudo registrar la notificación:", err);
    }
  }

  /* --- Google ----------------------------------------------------------- */

  if (hasGoogleWallet() && card.google_object_id) {
    try {
      const state = program.type === "stamps" ? card.stamps : Math.floor(card.points);

      await google.updateObjectState({
        suffix: card.serial,
        pointsLabel: face.primaryLabel,
        pointsValue: face.primaryValue,
        secondaryLabel: face.secondaryLabel,
        secondaryValue: face.secondaryValue,
        heroUri:
          program.type === "stamps"
            ? google.heroUrl(card.serial, state, program.stamp_icon, business.hero_version ?? 0)
            : undefined,
        notify: false, // el aviso lo mandamos como mensaje, con texto propio
      });

      if (notify && opts.message) {
        // Mejor que el notifyPreference del PATCH: acá controlamos el texto.
        // Ojo con el límite: tres notificaciones por tarjeta cada 24 horas,
        // sumando los dos mecanismos.
        await google.sendMessage(
          card.serial,
          ctx.business.name,
          opts.message,
          `s-${card.serial}-${Date.now()}`
        );
      }

      result.google = "ok";
    } catch (err) {
      result.google = "error";
      result.errors.push(`Google: ${(err as Error).message}`);
      console.error("[sync] Google Wallet:", err);
    }
  }

  /* --- Apple ------------------------------------------------------------ */

  if (hasAppleWallet() && opts.apple !== false) {
    try {
      // El push solo despierta al dispositivo: los datos los va a buscar él
      // mismo a nuestro web service. Por eso primero hay que haber actualizado
      // pass_updated_at en la base.
      const push = await pushCardUpdate(card.serial);
      result.apple = push.failed > 0 && push.sent === 0 ? "error" : "ok";
      if (push.failed > 0) {
        result.errors.push(`Apple: ${push.failed} envíos fallaron`);
      }
    } catch (err) {
      result.apple = "error";
      result.errors.push(`Apple: ${(err as Error).message}`);
      console.error("[sync] APNs:", err);
    }
  }

  if (notificationId) {
    const llego = result.google === "ok" || result.apple === "ok";
    await markNotification(
      notificationId,
      llego ? "sent" : "failed",
      llego ? undefined : result.errors.join("; ") || "ninguna billetera respondió"
    );
  }

  return result;
}

/**
 * Crea el objeto en Google Wallet para una tarjeta recién emitida.
 * Devuelve el link para guardarla, o null si Google no está configurado.
 */
export async function provisionGoogle(ctx: CardContext): Promise<string | null> {
  if (!hasGoogleWallet()) return null;

  const { card, program, customer, business } = ctx;
  if (!program.google_class_id) return null;

  const face = cardFace(card, program, await usadosDelMes(program, card.id));
  const classSuffix = program.google_class_id.split(".").slice(1).join(".");
  const state = program.type === "stamps" ? card.stamps : Math.floor(card.points);

  await google.ensureObject({
    suffix: card.serial,
    classSuffix,
    accountName: customer.name,
    accountId: card.serial,
    pointsLabel: face.primaryLabel,
    pointsValue: face.primaryValue,
    secondaryLabel: face.secondaryLabel,
    secondaryValue: face.secondaryValue,
    barcodeValue: card.serial,
    barcodeAltText: card.serial,
    heroUri:
      program.type === "stamps"
        ? google.heroUrl(card.serial, state, program.stamp_icon, business.hero_version ?? 0)
        : undefined,
    groupingId: business.slug,
  });

  await setGoogleObjectId(card.id, google.objectId(card.serial));

  return google.saveUrl(card.serial, classSuffix);
}
