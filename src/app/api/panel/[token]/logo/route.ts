/**
 * Subir, cambiar el fondo o borrar el logo del comercio.
 *
 *   POST   /api/panel/{token}/logo    multipart, campo "logo"
 *   PATCH  /api/panel/{token}/logo    { fondo: "auto" | "claro" | "oscuro" }
 *   DELETE /api/panel/{token}/logo
 *
 * El PATCH existe por el círculo de Google: el sistema adivina si el logo va
 * sobre fondo claro u oscuro midiendo sus píxeles, y acierta casi siempre. El
 * "casi" es el motivo de que el dueño pueda corregirlo sin volver a subir nada.
 */

import { z } from "zod";
import { comercioAutorizado } from "@/lib/panel-auth";
import {
  procesarLogo,
  guardarLogo,
  borrarLogo,
  cambiarFondoLogo,
  MAX_SUBIDA_LOGO,
  TIPOS_LOGO,
} from "@/lib/logo";
import { refrescarClase } from "@/lib/refrescar";

export const runtime = "nodejs";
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
    const f = form.get("logo");
    if (f instanceof File) archivo = f;
  } catch {
    return Response.json({ ok: false, error: "No se pudo leer el archivo." }, { status: 400 });
  }

  if (!archivo) return Response.json({ ok: false, error: "Elegí un archivo." }, { status: 400 });

  if (archivo.size > MAX_SUBIDA_LOGO) {
    return Response.json(
      { ok: false, error: "El logo pesa más de 5 MB. Suele ser una foto en vez de un logo." },
      { status: 413 }
    );
  }

  if (archivo.type && !TIPOS_LOGO.includes(archivo.type)) {
    return Response.json(
      { ok: false, error: "Tiene que ser PNG, JPG, WEBP o SVG. El PNG con fondo transparente es el que mejor queda." },
      { status: 415 }
    );
  }

  let png: Buffer;
  try {
    png = await procesarLogo(Buffer.from(await archivo.arrayBuffer()));
  } catch (err) {
    console.error("[logo] no se pudo procesar:", err);
    return Response.json(
      { ok: false, error: "No pudimos abrir ese archivo. Probá con un PNG." },
      { status: 400 }
    );
  }

  const version = await guardarLogo(business.id, png);
  const { aviso } = await refrescarClase(business.id, "El logo");
  return Response.json({ ok: true, version, aviso });
}

const Fondo = z.object({ fondo: z.enum(["auto", "claro", "oscuro"]) });

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const business = await comercioAutorizado(token);
  if (!business) {
    return Response.json({ ok: false, error: "Se cerró tu sesión, o el link no es válido. Volvé a entrar.", reason: "sin_acceso" }, { status: 401 });
  }

  let input: z.infer<typeof Fondo>;
  try {
    input = Fondo.parse(await req.json());
  } catch {
    return Response.json({ ok: false, error: "Opción inválida." }, { status: 400 });
  }

  await cambiarFondoLogo(business.id, input.fondo);
  const { aviso } = await refrescarClase(business.id, "El logo");
  return Response.json({ ok: true, aviso });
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

  await borrarLogo(business.id);
  const { aviso } = await refrescarClase(business.id, "El logo");
  return Response.json({ ok: true, aviso });
}
