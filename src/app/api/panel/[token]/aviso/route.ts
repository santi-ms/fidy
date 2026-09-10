/**
 * Mandar un aviso a los clientes, ahora.
 *
 *   GET   /api/panel/{token}/aviso?a=dormidos   → a cuántos les llegaría
 *   POST  /api/panel/{token}/aviso   { texto, a }
 *
 * El GET existe para que la pantalla pueda decir "le va a llegar a 34" antes de
 * apretar. Usa la misma consulta que el envío: contar de una forma y mandar de
 * otra es cómo se promete doscientos y llegan sesenta.
 */

import { z } from "zod";
import { comercioAutorizado } from "@/lib/panel-auth";
import { getActiveProgram } from "@/lib/db";
import { entregarAvisos } from "@/lib/enviar-aviso";
import {
  aQuienesLlega,
  anotarAviso,
  anotarEnviados,
  avisosDeHoy,
  POR_DIA,
  type Audiencia,
} from "@/lib/aviso-manual";

export const runtime = "nodejs";

const AUDIENCIAS = ["todos", "dormidos", "cerca"] as const;

const Body = z.object({
  // Ciento veinte caracteres: es lo que entra en la tarjeta sin que Google lo
  // corte con puntos suspensivos en la mitad de la frase.
  texto: z.string().trim().min(8).max(120),
  a: z.enum(AUDIENCIAS),
});

async function puerta(token: string) {
  const business = await comercioAutorizado(token);
  if (!business) return null;
  const program = await getActiveProgram(business.id);
  return program ? { business, program } : null;
}

const SIN_ACCESO = {
  ok: false,
  error: "Se cerró tu sesión, o el link no es válido. Volvé a entrar.",
  reason: "sin_acceso",
};

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ctx = await puerta(token);
  if (!ctx) return Response.json(SIN_ACCESO, { status: 401 });

  const a = new URL(req.url).searchParams.get("a") ?? "todos";
  if (!AUDIENCIAS.includes(a as Audiencia)) {
    return Response.json({ ok: false, error: "Ese grupo no existe." }, { status: 400 });
  }

  const gente = await aQuienesLlega(ctx.business.id, ctx.program.id, a as Audiencia, "", "");
  return Response.json({
    ok: true,
    cuantos: gente.length,
    quedan: Math.max(0, POR_DIA - (await avisosDeHoy(ctx.business.id))),
  });
}

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ctx = await puerta(token);
  if (!ctx) return Response.json(SIN_ACCESO, { status: 401 });

  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await req.json());
  } catch {
    return Response.json(
      { ok: false, error: "El aviso va entre 8 y 120 caracteres." },
      { status: 400 },
    );
  }

  /*
   * El tope del día se mira ACÁ y no sólo en la pantalla.
   *
   * Dos pestañas abiertas, o el botón apretado dos veces, alcanzan para
   * saltearse un límite que sólo viva en el navegador. Y el costo de saltearlo
   * no es un número feo en una tabla: es el cliente que no ve el sello que
   * acaba de sumar porque el cupo de Google se lo comieron dos avisos.
   */
  if ((await avisosDeHoy(ctx.business.id)) >= POR_DIA) {
    return Response.json(
      {
        ok: false,
        error:
          "Hoy ya mandaste tu aviso. Se puede uno por día: las billeteras dejan " +
          "pocas notificaciones diarias por tarjeta, y hay que dejarle lugar a los " +
          "avisos de sello. Mañana podés mandar otro.",
      },
      { status: 429 },
    );
  }

  const encabezado = ctx.business.name;

  /*
   * Primero se mira a quiénes, y recién después se anota la campaña.
   *
   * Al revés —anotar y después buscar— un envío que no alcanzaba a nadie
   * igual quemaba el cupo del día. Le pasó a la primera versión probándola: el
   * comercio elegía mal el grupo, no se mandaba nada, y se quedaba sin poder
   * mandar el aviso de verdad hasta el día siguiente.
   */
  const gente = await aQuienesLlega(
    ctx.business.id,
    ctx.program.id,
    input.a,
    input.texto,
    encabezado,
  );

  if (gente.length === 0) {
    return Response.json({
      ok: true,
      enviados: 0,
      salteados: 0,
      aviso:
        "No hay nadie en ese grupo ahora mismo, así que no se mandó nada. No te " +
        "gastaste el aviso del día.",
    });
  }

  const campaignId = await anotarAviso(ctx.business.id, ctx.program.id, input.a, input.texto);
  const { sent, skipped, failed } = await entregarAvisos(
    gente.map((g) => ({ ...g, campaignId })),
  );
  await anotarEnviados(campaignId, sent);

  return Response.json({
    ok: true,
    enviados: sent,
    salteados: skipped,
    fallados: failed,
    aviso:
      skipped > 0
        ? `Le llegó a ${sent}. A ${skipped} no, porque ya recibieron el máximo de avisos que permite la billetera en 24 horas.`
        : null,
  });
}
