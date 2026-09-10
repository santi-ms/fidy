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
import { medirQR, QR_MM, QR_MM_MINIMO, DPI } from "@/lib/qr-medidas";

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
  const mm = Number(url.searchParams.get("mm") ?? QR_MM);
  if (!Number.isFinite(mm) || mm < QR_MM_MINIMO || mm > 120) {
    return new Response(
      `El símbolo va entre ${QR_MM_MINIMO} y 120 mm. Por debajo de ${QR_MM_MINIMO} no se lee a la distancia de un mostrador.`,
      { status: 400 },
    );
  }

  const destino = `${publicEnv.siteUrl}/q/${codigo}`;

  // Se le pregunta a la librería cuántos módulos tiene, en vez de darlo por
  // sabido: depende del largo de la dirección, y la dirección lleva el dominio.
  const grilla = QRCode.create(destino, { errorCorrectionLevel: "H" });
  const medida = medirQR(grilla.modules.size, mm);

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
