/**
 * Volver a subir a las billeteras lo que el comercio acaba de cambiar.
 *
 * Existe porque el bloque estaba copiado en siete endpoints —logo, color,
 * sello, foto, premio, nombre del programa, nombre del local— y cada copia
 * podía quedar distinta de las otras. Ya pasó una vez: `retryGoogleClass` no
 * mandaba las condiciones del programa, así que el comercio cambiaba la
 * cantidad de sellos, la tarjeta mostraba el número nuevo, y el reverso seguía
 * diciendo el viejo. Con una sola función, el próximo campo que se agregue
 * llega a todos lados o a ninguno.
 *
 * La regla que encodea es la misma en los siete casos: si Google o Apple
 * fallan, el cambio del comercio NO se revierte. Ya está guardado y se ve en el
 * panel, en el cartel y en la página de la tarjeta. Perder lo que alguien acaba
 * de escribir por un error de red de un tercero es peor que mostrar el dato
 * viejo en un celular durante unos minutos.
 *
 * APPLE VA APARTE DE GOOGLE, y no es un detalle. En Google alcanza con subir la
 * clase: una llamada y trescientas tarjetas cambian. En Apple no existe la
 * clase: cada iPhone tiene su copia del pase y sólo la reemplaza cuando (a) se
 * lo despierta con un push y (b) al venir a preguntar, la fecha del pase en la
 * base es más nueva que la que él tiene. Hasta ahora esta función hacía la
 * clase de Google y nada más, así que el comercio cambiaba el premio de "un
 * café a los 10" a "un alfajor a los 8", los Android lo mostraban al toque, y
 * los iPhone seguían con la promesa vieja hasta la próxima compra de cada
 * cliente, que es cuando la venta le mueve la fecha a esa tarjeta puntual.
 */

import { sql, getActiveProgram, cardsDelPrograma, marcarPasesCambiados } from "./db";
import { retryGoogleClass } from "./admin";
import { syncCard } from "./sync-card";
import { pushProgramUpdate } from "./apple-push";
import { hasGoogleWallet, hasAppleWallet } from "./env";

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
  const program = await getActiveProgram(businessId);
  if (!program) return { aviso: null };

  const avisos: string[] = [];

  /* --- Google: la clase ------------------------------------------------- */

  if (hasGoogleWallet() && program.google_class_id) {
    try {
      await retryGoogleClass(businessId);
      await sql()`update programs set google_class_synced_at = now() where id = ${program.id}`;
    } catch (err) {
      console.error(`[refrescar] falló la clase al cambiar ${queCambio}:`, err);
      avisos.push("Android");
    }
  }

  /* --- Apple: fecha nueva en todos los pases, y un push a cada iPhone --- */

  if (hasAppleWallet()) {
    try {
      // Primero la fecha, después el push: el teléfono viene a preguntar
      // apenas se despierta, y si la fecha todavía no se movió no encuentra
      // nada y no vuelve a preguntar.
      await marcarPasesCambiados(program.id);
      const push = await pushProgramUpdate(program.id);
      if (push.failed > 0 && push.sent === 0) avisos.push("iPhone");
    } catch (err) {
      console.error(`[refrescar] falló Apple al cambiar ${queCambio}:`, err);
      avisos.push("iPhone");
    }
  }

  if (avisos.length === 0) return { aviso: null };
  return {
    aviso: `${queCambio} quedó guardado, pero las tarjetas de ${avisos.join(" y ")} pueden tardar unos minutos en mostrarlo.`,
  };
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

  // Apple ya está: refrescarClase movió la fecha de todos los pases y despertó
  // a todos los iPhone. Acá sólo queda Google, que es tarjeta por tarjeta.
  const seriales = await cardsDelPrograma(program.id, TOPE_REFRESCO);
  for (const s of seriales) {
    try {
      await syncCard(s, { notify: opts.notificar ?? false, message: opts.mensaje, apple: false });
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
