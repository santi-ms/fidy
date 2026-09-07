/**
 * Volver a subir a Google lo que el comercio acaba de cambiar.
 *
 * Existe porque el bloque estaba copiado en siete endpoints —logo, color,
 * sello, foto, premio, nombre del programa, nombre del local— y cada copia
 * podía quedar distinta de las otras. Ya pasó una vez: `retryGoogleClass` no
 * mandaba las condiciones del programa, así que el comercio cambiaba la
 * cantidad de sellos, la tarjeta mostraba el número nuevo, y el reverso seguía
 * diciendo el viejo. Con una sola función, el próximo campo que se agregue
 * llega a todos lados o a ninguno.
 *
 * La regla que encodea es la misma en los siete casos: si Google falla, el
 * cambio del comercio NO se revierte. Ya está guardado y se ve en el panel, en
 * el cartel y en la página de la tarjeta. Perder lo que alguien acaba de
 * escribir por un error de red de un tercero es peor que mostrar el dato viejo
 * en Android durante unos minutos.
 */

import { sql, getActiveProgram, cardsDelPrograma } from "./db";
import { retryGoogleClass } from "./admin";
import { syncCard } from "./sync-card";
import { hasGoogleWallet } from "./env";

/** Cuántas tarjetas se refrescan en el momento. Ver el comentario de abajo. */
export const TOPE_REFRESCO = 60;

export interface Refresco {
  /** Qué contarle al comercio si algo no salió. null si salió todo bien. */
  aviso: string | null;
}

/**
 * Sube la clase con los datos de ahora.
 *
 * Alcanza para casi todo, porque la clase define lo que comparten todas las
 * tarjetas de un comercio: el emisor, el nombre del programa, el color, el
 * logo, la franja y las condiciones. Una llamada actualiza trescientas
 * tarjetas.
 */
export async function refrescarClase(
  businessId: string,
  queCambio: string
): Promise<Refresco> {
  if (!hasGoogleWallet()) return { aviso: null };

  const program = await getActiveProgram(businessId);
  if (!program?.google_class_id) return { aviso: null };

  try {
    await retryGoogleClass(businessId);
    await sql()`update programs set google_class_synced_at = now() where id = ${program.id}`;
    return { aviso: null };
  } catch (err) {
    console.error(`[refrescar] falló la clase al cambiar ${queCambio}:`, err);
    return {
      aviso: `${queCambio} quedó guardado, pero las tarjetas de Android pueden tardar unos minutos en mostrarlo.`,
    };
  }
}

/**
 * Además de la clase, refresca las tarjetas una por una.
 *
 * Hace falta sólo cuando lo que cambió está en la CARA de la tarjeta y no en el
 * reverso: el premio en un programa de puntos, el nombre del programa en un
 * abono. Eso vive en cada objeto, no en la clase, así que sin esto el cliente
 * sigue viendo el dato viejo en su pantalla bloqueada.
 *
 * Va con tope porque es una llamada por tarjeta contra un límite de veinte por
 * segundo: trescientas tarjetas serían quince segundos y se comerían el tiempo
 * de la función. Las que no entran se ponen al día solas en la próxima venta,
 * que es cuando el cliente vuelve a mirar.
 */
export async function refrescarClaseYTarjetas(
  businessId: string,
  queCambio: string,
  opts: { notificar?: boolean; mensaje?: string } = {}
): Promise<Refresco> {
  const r = await refrescarClase(businessId, queCambio);

  const program = await getActiveProgram(businessId);
  if (!program) return r;

  const seriales = await cardsDelPrograma(program.id, TOPE_REFRESCO);
  for (const s of seriales) {
    try {
      await syncCard(s, { notify: opts.notificar ?? false, message: opts.mensaje });
    } catch (err) {
      console.error("[refrescar] no se pudo refrescar", s, err);
    }
  }

  if (seriales.length === TOPE_REFRESCO) {
    return {
      aviso:
        r.aviso ??
        `Tus primeros ${TOPE_REFRESCO} clientes ya lo tienen; el resto lo va a ver en su próxima compra.`,
    };
  }
  return r;
}
