/**
 * Prospectos: marcar a uno, o subir una lista nueva.
 *
 *   PATCH /api/admin/prospectos  { id, estado?, notas? }
 *   POST  /api/admin/prospectos  { fuente, rubro?, ciudad?, filas: [...] }
 *
 * Las dos piden sesión de agencia (o la llave de emergencia). El PATCH deja
 * anotado QUIÉN marcó: es la única forma de que el socio sepa que ese
 * prospecto ya tiene dueño y no le escriba de nuevo. Por la llave de
 * emergencia no hay nombre, y queda "agencia".
 */

import { z } from "zod";
import { puedeAdministrar, usuarioConectado } from "@/lib/admin-auth";
import { guardarProspecto, importarProspectos, cambiadosDesde } from "@/lib/prospectos";

export const runtime = "nodejs";

const Cambio = z.object({
  id: z.string().uuid(),
  estado: z.enum(["nuevo", "contactado", "interesado", "descartado", "cliente"]).optional(),
  notas: z.string().max(500).optional(),
});

const Lista = z.object({
  fuente: z.enum(["maps", "instagram"]),
  rubro: z.string().trim().max(60).optional(),
  ciudad: z.string().trim().max(80).optional(),
  filas: z
    .array(
      z.object({
        nombre: z.string().max(200),
        telefono: z.string().max(60).optional(),
        instagram: z.string().max(80).optional(),
        rubro: z.string().max(60).optional(),
      }),
    )
    .min(1)
    .max(2000),
});

export async function PATCH(req: Request) {
  if (!(await puedeAdministrar(req))) {
    return Response.json({ ok: false, error: "No autorizado." }, { status: 401 });
  }
  let input: z.infer<typeof Cambio>;
  try {
    input = Cambio.parse(await req.json());
  } catch {
    return Response.json({ ok: false, error: "Revisá los datos." }, { status: 400 });
  }

  const yo = await usuarioConectado();
  const quien = yo?.nombre?.trim() || yo?.email || "agencia";

  const r = await guardarProspecto(input.id, { estado: input.estado, notas: input.notas }, quien);
  if (!r.ok && r.motivo === "no-existe") {
    return Response.json({ ok: false, error: "Ese prospecto no existe." }, { status: 404 });
  }
  if (!r.ok) {
    return Response.json(
      { ok: false, error: `Ya le escribió ${r.de}.`, reason: "ya_tiene_dueno", de: r.de, cuando: r.cuando },
      { status: 409 },
    );
  }
  return Response.json({ ok: true, quien });
}

/** Lo que cambió desde `?desde=`: la pantalla se pone al día sin recargar. */
export async function GET(req: Request) {
  if (!(await puedeAdministrar(req))) {
    return Response.json({ ok: false, error: "No autorizado." }, { status: 401 });
  }
  const desde = new URL(req.url).searchParams.get("desde");
  if (!desde || Number.isNaN(Date.parse(desde))) {
    return Response.json({ ok: false, error: "Falta desde." }, { status: 400 });
  }
  return Response.json({ ok: true, cambiados: await cambiadosDesde(desde) });
}

export async function POST(req: Request) {
  if (!(await puedeAdministrar(req))) {
    return Response.json({ ok: false, error: "No autorizado." }, { status: 401 });
  }
  let input: z.infer<typeof Lista>;
  try {
    input = Lista.parse(await req.json());
  } catch (err) {
    const issue = err instanceof z.ZodError ? err.issues[0]?.message : "Revisá el archivo.";
    return Response.json({ ok: false, error: issue }, { status: 400 });
  }

  try {
    const r = await importarProspectos(input.fuente, input.filas, {
      rubro: input.rubro,
      ciudad: input.ciudad,
    });
    return Response.json({ ok: true, ...r });
  } catch (err) {
    console.error("[prospectos] no se pudo importar:", err);
    return Response.json({ ok: false, error: "No se pudo guardar la lista." }, { status: 500 });
  }
}
