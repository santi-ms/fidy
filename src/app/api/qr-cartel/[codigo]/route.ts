/**
 * El QR de un cartel, ya medido para imprimir.
 *
 *   GET /api/qr-cartel/K7M3PQ?mm=40   → PNG, y las medidas en las cabeceras
 *   Authorization: Bearer {ADMIN_TOKEN}
 *
 * Existe para que el panel de agencia pueda armar los carteles en el navegador.
 * La cuenta de cuántos píxeles tiene que medir el código para que cada módulo
 * caiga en píxeles enteros vive en un solo lado (`qr-medidas.ts`) y se resuelve
 * acá, no en el cliente: es la misma cuenta que hace el script de la terminal, y
 * dos copias de una cuenta terminan siendo dos cuentas distintas.
 *
 * PIDE EL TOKEN DE AGENCIA aunque el QR en sí no sea secreto: el que sí es
 * sensible es el listado. Sin token, esta dirección sería un oráculo para
 * probar códigos de a uno y ver cuáles existen.
 *
 * Devuelve el PNG y, en las cabeceras, cuánto mide impreso. El navegador dibuja
 * la imagen en su tamaño natural, sin reescalarla: cualquier reescalado le
 * lavaría los bordes a los módulos y es justo lo que estamos evitando.
 */

import QRCode from "qrcode";
import { adminTokenIsValid } from "@/lib/admin";
import { normalizarCodigo } from "@/lib/carteles";
import { sql } from "@/lib/db";
import { publicEnv } from "@/lib/env";
import { medirQR, medirQRaCaja, QR_MM, DPI } from "@/lib/qr-medidas";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ codigo: string }> }) {
  const auth = req.headers.get("authorization") ?? "";
  if (!adminTokenIsValid(auth.replace(/^Bearer\s+/i, "").trim())) {
    return new Response("No autorizado.", { status: 401 });
  }

  const { codigo: bruto } = await params;
  const codigo = normalizarCodigo(bruto);
  if (!codigo) return new Response("Ese código no tiene forma de código.", { status: 400 });

  const filas = (await sql()`
    select codigo from carteles where codigo = ${codigo} limit 1
  `) as Array<{ codigo: string }>;
  if (filas.length === 0) return new Response(`No existe el cartel ${codigo}.`, { status: 404 });

  const url = new URL(req.url);
  const destino = `${publicEnv.siteUrl}/q/${codigo}`;

  // Se le pregunta a la librería cuántos módulos tiene, en vez de darlo por
  // sabido: depende del largo de la dirección, y la dirección lleva el dominio.
  const grilla = QRCode.create(destino, { errorCorrectionLevel: "H" });

  /*
   * Dos formas de pedir el tamaño, y la que importa es la segunda.
   *
   *   ?mm=40      el símbolo impreso, cuando lo elige una persona.
   *   ?caja=437   los píxeles del recuadro que el arte ya reservó.
   *
   * Con `caja` el código se ajusta a ese recuadro en vez de a un número
   * redondo, que es lo que hace que la placa no le cambie la composición al
   * cartel. Es un cálculo distinto —redondea al módulo más cercano en vez de
   * para arriba— y por eso vive en la librería y no acá.
   */
  const caja = Number(url.searchParams.get("caja"));
  let medida;
  if (Number.isFinite(caja) && caja > 0) {
    if (caja < 80 || caja > 4000) return new Response("Ese recuadro no tiene un tamaño creíble.", { status: 400 });
    medida = medirQRaCaja(grilla.modules.size, Math.round(caja));
  } else {
    const mm = Number(url.searchParams.get("mm") ?? QR_MM);
    if (!Number.isFinite(mm) || mm < 26 || mm > 120) {
      return new Response("El símbolo va entre 26 y 120 mm.", { status: 400 });
    }
    medida = medirQR(grilla.modules.size, mm);
  }

  if (medida.simboloMm < 26) {
    return new Response(
      `Con ese recuadro el símbolo queda en ${medida.simboloMm.toFixed(1)} mm y no se lee a la distancia de un mostrador.`,
      { status: 400 },
    );
  }

  const png = await QRCode.toBuffer(destino, {
    type: "png",
    width: medida.imagenPx,
    margin: 4, // la zona de silencio de la norma
    errorCorrectionLevel: "H",
    color: { dark: "#000000", light: "#FFFFFF" },
  });

  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "no-store",
      "X-Destino": destino,
      "X-Imagen-Px": String(medida.imagenPx),
      "X-Simbolo-Mm": medida.simboloMm.toFixed(2),
      "X-Imagen-Mm": medida.imagenMm.toFixed(2),
      "X-Escala": String(medida.escala),
      "X-Dpi": String(DPI),
      // Sin esto el navegador no puede leer ninguna de las de arriba.
      "Access-Control-Expose-Headers":
        "X-Destino, X-Imagen-Px, X-Simbolo-Mm, X-Imagen-Mm, X-Escala, X-Dpi",
    },
  });
}
