/**
 * Los parámetros del programa, para los cinco tipos que no son de sellos.
 *
 *   PATCH /api/panel/{token}/parametros
 *
 * Hasta acá el comercio podía cambiar cuántos sellos pide el premio, pero un
 * local de puntos no podía tocar su tasa por ningún lado, uno de cashback no
 * podía mover sus porcentajes, y una gift card no podía cambiar con cuánto
 * arranca. Cinco de los seis tipos eran de sólo lectura después del alta: para
 * cambiar un número había que escribirle a Santi.
 *
 * Va todo en un endpoint y no en uno por campo porque los tres números de un
 * programa de niveles —el porcentaje bajo, el alto y el umbral— se piensan
 * juntos y se guardan juntos. Guardarlos de a uno dejaría estados intermedios
 * absurdos, como un nivel alto que paga menos que el bajo.
 *
 * Ninguno de estos cambios toca las tarjetas emitidas: los puntos, el saldo y
 * lo gastado por cada cliente siguen siendo los mismos. Lo único que cambia es
 * cuánto suma de acá en adelante. La excepción es el saldo inicial de la gift
 * card, que por definición sólo aplica a las que se emitan desde ahora.
 */

import { z } from "zod";
import { getActiveProgram, sql } from "@/lib/db";
import { comercioAutorizado } from "@/lib/panel-auth";
import { refrescarClase, refrescarClaseYTarjetas } from "@/lib/refrescar";

export const runtime = "nodejs";
export const maxDuration = 60;

const Body = z.object({
  /** Puntos por cada peso. 0,01 es "un punto cada $100". */
  puntosPorPeso: z.number().positive().max(1000).optional(),
  /** Cuántos puntos cuesta el premio. */
  puntosDelPremio: z.number().positive().max(1_000_000).optional(),
  /** Beneficio de bienvenida, en porcentaje. Descuento y cashback. */
  nivelInicial: z.number().min(0).max(100).optional(),
  /** Beneficio del cliente fiel. */
  nivelAlto: z.number().min(0).max(100).optional(),
  /** A partir de cuánto gastado se llega al nivel alto. */
  umbralAlto: z.number().nonnegative().max(100_000_000).optional(),
  /** Consumos incluidos por mes, en abono. */
  cupoMensual: z.number().int().min(1).max(500).optional(),
  /** Con cuánto arranca cada gift card nueva. */
  saldoInicial: z.number().nonnegative().max(100_000_000).optional(),
});

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const business = await comercioAutorizado(token);
  if (!business) {
    return Response.json({ ok: false, error: "Se cerró tu sesión, o el link no es válido. Volvé a entrar.", reason: "sin_acceso" }, { status: 401 });
  }

  const program = await getActiveProgram(business.id);
  if (!program) {
    return Response.json({ ok: false, error: "Tu local no tiene programa activo." }, { status: 409 });
  }

  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await req.json());
  } catch (err) {
    const issue = err instanceof z.ZodError ? err.issues[0]?.message : "Revisá los números.";
    return Response.json({ ok: false, error: issue }, { status: 400 });
  }

  switch (program.type) {
    case "points": {
      if (input.puntosPorPeso === undefined) {
        return Response.json({ ok: false, error: "Falta la tasa." }, { status: 400 });
      }
      await sql()`
        update programs
           set points_per_unit  = ${input.puntosPorPeso},
               points_required  = coalesce(${input.puntosDelPremio ?? null}::numeric, points_required)
         where id = ${program.id}
      `;
      break;
    }

    case "discount":
    case "cashback": {
      const bajo = input.nivelInicial;
      const alto = input.nivelAlto;
      const umbral = input.umbralAlto;
      if (bajo === undefined || alto === undefined || umbral === undefined) {
        return Response.json({ ok: false, error: "Faltan datos de los niveles." }, { status: 400 });
      }
      // Un nivel alto que da menos que el inicial no es un error de tipeo que
      // convenga guardar: el cliente que más gastó cobraría menos, y se
      // enteraría comprando.
      if (alto < bajo) {
        return Response.json(
          {
            ok: false,
            error: "El nivel del cliente fiel no puede dar menos que el de bienvenida.",
            reason: "niveles_invertidos",
          },
          { status: 400 }
        );
      }
      const tiers = [
        { name: "Inicial", threshold: 0, value: bajo },
        { name: "Frecuente", threshold: umbral, value: alto },
      ];
      await sql()`
        update programs set tiers = ${JSON.stringify(tiers)}::jsonb where id = ${program.id}
      `;
      break;
    }

    case "membership": {
      if (input.cupoMensual === undefined) {
        return Response.json({ ok: false, error: "Falta el cupo." }, { status: 400 });
      }
      await sql()`
        update programs set monthly_quota = ${input.cupoMensual} where id = ${program.id}
      `;
      break;
    }

    case "giftcard": {
      if (input.saldoInicial === undefined) {
        return Response.json({ ok: false, error: "Falta el saldo." }, { status: 400 });
      }
      await sql()`
        update programs set initial_balance = ${input.saldoInicial} where id = ${program.id}
      `;
      break;
    }

    default:
      return Response.json(
        { ok: false, error: "Los sellos se cambian desde su propia sección." },
        { status: 409 }
      );
  }

  /*
   * Qué hay que refrescar.
   *
   * En descuento y en abono, el número cambia lo que dice la CARA de la tarjeta
   * —el porcentaje que le corresponde hoy, el cupo del mes— así que hay que
   * tocar cada objeto. En puntos, cashback y gift card la cara muestra el saldo
   * del cliente, que no cambió: alcanza con la clase.
   */
  const tocaLaCara = program.type === "discount" || program.type === "membership";
  const { aviso } = tocaLaCara
    ? await refrescarClaseYTarjetas(business.id, "El cambio")
    : await refrescarClase(business.id, "El cambio");

  return Response.json({ ok: true, aviso });
}
