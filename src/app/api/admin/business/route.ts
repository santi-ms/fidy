/**
 * Alta de un comercio.
 *
 *   POST /api/admin/business
 *   Authorization: Bearer {ADMIN_TOKEN}
 *
 * Lo usa el panel de agencia. No está pensado para que lo llame nadie más, y
 * por eso valida el token de administración antes de leer siquiera el cuerpo.
 */

import { z } from "zod";
import { adminTokenIsValid, createBusiness, retryGoogleClass } from "@/lib/admin";

export const runtime = "nodejs";

const Tier = z.object({
  name: z.string().min(1).max(30),
  threshold: z.number().nonnegative(),
  value: z.number().nonnegative(),
});

const Body = z.object({
  name: z.string().min(2).max(80),
  slug: z.string().max(48).optional(),
  phone: z.string().max(30).optional(),
  address: z.string().max(160).optional(),
  city: z.string().max(80).optional(),
  brandColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "El color va en formato #RRGGBB")
    .optional(),
  textColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  logoUrl: z.string().url().optional().or(z.literal("")),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),

  programType: z.enum([
    "stamps",
    "points",
    "discount",
    "cashback",
    "membership",
    "giftcard",
  ]),
  programName: z.string().min(2).max(80),
  stampsRequired: z.number().int().min(2).max(40).optional(),
  rewardText: z.string().max(80).optional(),
  stampIcon: z.enum(["circle", "coffee", "star", "heart", "check", "paw"]).optional(),
  pointsPerUnit: z.number().positive().max(1000).optional(),
  tiers: z.array(Tier).max(6).optional(),
  monthlyQuota: z.number().int().min(1).max(500).optional(),
  initialBalance: z.number().nonnegative().optional(),
  staffPin: z.string().regex(/^\d{4,6}$/).optional(),
});

function authorized(req: Request): boolean {
  const header = req.headers.get("authorization") ?? "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? adminTokenIsValid(match[1].trim()) : false;
}

export async function POST(req: Request) {
  if (!authorized(req)) {
    return Response.json({ ok: false, error: "No autorizado." }, { status: 401 });
  }

  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await req.json());
  } catch (err) {
    const issue =
      err instanceof z.ZodError
        ? `${err.issues[0]?.path.join(".")}: ${err.issues[0]?.message}`
        : "Revisá los datos.";
    return Response.json({ ok: false, error: issue }, { status: 400 });
  }

  // Un programa de sellos sin cantidad no tiene sentido: se usa el valor más
  // común del rubro antes que dejar el comercio a medio configurar.
  if (input.programType === "stamps" && !input.stampsRequired) {
    input.stampsRequired = 10;
  }

  try {
    const result = await createBusiness({
      ...input,
      logoUrl: input.logoUrl || undefined,
    });
    return Response.json({ ok: true, ...result });
  } catch (err) {
    console.error("[admin] alta fallida:", err);
    return Response.json(
      { ok: false, error: "No se pudo crear el comercio." },
      { status: 500 }
    );
  }
}

/** Reintenta la clase de Google de un comercio que quedó sin ella. */
export async function PATCH(req: Request) {
  if (!authorized(req)) {
    return Response.json({ ok: false, error: "No autorizado." }, { status: 401 });
  }

  try {
    const { businessId } = (await req.json()) as { businessId?: string };
    if (!businessId) {
      return Response.json({ ok: false, error: "Falta el comercio." }, { status: 400 });
    }
    const classId = await retryGoogleClass(businessId);
    return Response.json({ ok: true, classId });
  } catch (err) {
    return Response.json(
      { ok: false, error: (err as Error).message },
      { status: 500 }
    );
  }
}
