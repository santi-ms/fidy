/**
 * Subir o borrar la foto del comercio.
 *
 *   POST   /api/panel/{token}/foto    multipart, campo "foto"
 *   DELETE /api/panel/{token}/foto
 *
 * La llave es el token del panel, igual que el resto del panel: quien lo tiene
 * es el dueño.
 *
 * Después de guardar se vuelve a subir la clase a Google y se refrescan las
 * tarjetas ya emitidas. Sin eso, el comercio cambia la foto, ve la nueva en su
 * panel, y sus clientes siguen con la vieja hasta que alguien compre algo. Eso
 * se lee como que el sistema no funciona.
 */

import { comercioAutorizado } from "@/lib/panel-auth";
import { procesarFoto, guardarFoto, borrarFoto, MAX_SUBIDA, TIPOS_ACEPTADOS } from "@/lib/foto";
import { refrescarClase } from "@/lib/refrescar";

export const runtime = "nodejs";

/** Procesar una foto de 8 MB con sharp lleva unos segundos. */
export const maxDuration = 30;

export async function POST(
  req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const business = await comercioAutorizado(token);
  if (!business) {
    return Response.json({ ok: false, error: "Se cerró tu sesión, o el link no es válido. Volvé a entrar.", reason: "sin_acceso" }, { status: 401 });
  }

  let archivo: File | null = null;
  try {
    const form = await req.formData();
    const f = form.get("foto");
    if (f instanceof File) archivo = f;
  } catch {
    return Response.json({ ok: false, error: "No se pudo leer el archivo." }, { status: 400 });
  }

  if (!archivo) {
    return Response.json({ ok: false, error: "Elegí una foto." }, { status: 400 });
  }

  if (archivo.size > MAX_SUBIDA) {
    return Response.json(
      {
        ok: false,
        error: "La foto pesa más de 8 MB. Sacale una con menos calidad o mandala por WhatsApp.",
      },
      { status: 413 }
    );
  }

  // El tipo que declara el navegador no se cree del todo: es un dato del
  // cliente. Se usa para rechazar rápido lo obvio, y el filtro de verdad es
  // sharp, que revienta si los bytes no son una imagen.
  if (archivo.type && !TIPOS_ACEPTADOS.includes(archivo.type)) {
    return Response.json(
      { ok: false, error: "Tiene que ser una foto: JPG, PNG o HEIC." },
      { status: 415 }
    );
  }

  let jpeg: Buffer;
  try {
    jpeg = await procesarFoto(Buffer.from(await archivo.arrayBuffer()));
  } catch (err) {
    console.error("[foto] no se pudo procesar:", err);
    return Response.json(
      { ok: false, error: "No pudimos abrir esa foto. Probá con otra." },
      { status: 400 }
    );
  }

  const version = await guardarFoto(business.id, jpeg);

  const { aviso } = await refrescarClase(business.id, "La foto");

  return Response.json({ ok: true, version, aviso });
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const business = await comercioAutorizado(token);
  if (!business) {
    return Response.json({ ok: false, error: "Se cerró tu sesión, o el link no es válido. Volvé a entrar.", reason: "sin_acceso" }, { status: 401 });
  }

  await borrarFoto(business.id);
  const { aviso } = await refrescarClase(business.id, "La foto");

  return Response.json({ ok: true, aviso });
}
