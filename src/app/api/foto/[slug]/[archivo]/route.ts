/**
 * La foto del comercio, servida a Google y a Apple.
 *
 *   GET /api/foto/{slug}/{version}-{medida}.jpg
 *
 * La versión va en la dirección, no en un parámetro de consulta. Google cachea
 * por URL completa en su CDN y hay reportes viejos de que ignora los query
 * strings al indexar; con la versión adentro del nombre del archivo, cada foto
 * es un recurso distinto sin depender de cómo interprete nadie los parámetros.
 *
 * Por eso mismo la respuesta se marca inmutable por un año: esta dirección
 * exacta nunca va a devolver otra cosa. Cuando el comercio cambia la foto, la
 * versión sube y la dirección es otra.
 *
 * Es pública a propósito. La descargan servidores de Google y de Apple, que no
 * tienen ninguna credencial nuestra, así que no puede estar detrás de un token.
 * Lo que se expone es la foto del frente de un local, que el comercio eligió
 * mostrarle a sus clientes.
 */

import { leerFoto, derivar, esMedida } from "@/lib/foto";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string; archivo: string }> }
) {
  const { slug, archivo } = await params;

  // "3-google.jpg" → version 3, medida google.
  const m = archivo.match(/^(\d+)-([a-z0-9]+)\.jpg$/i);
  if (!m) return new Response("Nombre inválido", { status: 400 });

  const medida = m[2].toLowerCase();
  if (!esMedida(medida)) return new Response("Medida inválida", { status: 400 });

  const foto = await leerFoto(slug);
  if (!foto) return new Response("Sin foto", { status: 404 });

  // La versión de la URL no se comprueba contra la guardada a propósito. Si el
  // comercio cambió la foto, la dirección vieja tiene que seguir devolviendo
  // algo: Google y Apple guardan la URL adentro del pase y la vuelven a pedir
  // días después. Devolver 404 ahí deja la tarjeta sin franja hasta que se
  // regenere el pase entero. Sirviendo la actual, la tarjeta se pone al día
  // sola en la próxima descarga.
  const bytes = await derivar(foto.blob, medida);

  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Length": String(bytes.length),
    },
  });
}
