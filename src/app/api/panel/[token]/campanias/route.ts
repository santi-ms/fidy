/**
 * Editar las campañas automáticas.
 *
 *   PATCH /api/panel/{token}/campanias   { id, mensaje?, activa?, dias?, sellos? }
 *
 * Es el endpoint que más cuidado necesita del panel, y no por lo técnico: lo
 * que se guarda acá sale al celular de los clientes del comercio, a su nombre y
 * sin que nadie lo lea antes. Un texto mal escrito no molesta, hace que saquen
 * la tarjeta de la billetera.
 *
 * De ahí las validaciones que parecen exageradas:
 *
 *   · Largo. En la pantalla bloqueada entran unos 120 caracteres antes de que
 *     el sistema corte con puntos suspensivos. Un mensaje cortado a la mitad se
 *     lee como un error del comercio.
 *   · Los comodines. `{faltan}` en una campaña que no es de sellos se
 *     reemplazaría por cero y el cliente leería "te faltan 0 sellos". Si el
 *     comodín no existe, queda escrito literal en el celular de la persona.
 */

import { z } from "zod";
import { sql } from "@/lib/db";
import { comercioAutorizado } from "@/lib/panel-auth";

export const runtime = "nodejs";

/** Lo que el cron sabe reemplazar. Cualquier otra cosa entre llaves es un error. */
const COMODINES = ["nombre", "comercio", "faltan", "premio"] as const;

/** Los que sólo tienen sentido en la campaña de "a un paso del premio". */
const SOLO_SELLOS = ["faltan", "premio"];

// Sin `export`: un archivo de ruta de Next sólo puede exportar los nombres
// que el framework conoce, y cualquier otro rompe el build.
const LARGO_MAXIMO = 160;

const Body = z.object({
  id: z.uuid(),
  mensaje: z.string().trim().min(10, "El mensaje es muy corto.").max(LARGO_MAXIMO).optional(),
  activa: z.boolean().optional(),
  dias: z.number().int().min(7).max(365).optional(),
  sellos: z.number().int().min(1).max(10).optional(),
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

  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await req.json());
  } catch (err) {
    const issue = err instanceof z.ZodError ? err.issues[0]?.message : "Revisá los datos.";
    return Response.json({ ok: false, error: issue }, { status: 400 });
  }

  // La campaña tiene que ser de ESTE comercio. Sin esto, el token del panel de
  // un local serviría para editarle los mensajes a otro.
  const filas = (await sql()`
    select id, kind from campaigns
     where id = ${input.id} and business_id = ${business.id}
     limit 1
  `) as Array<{ id: string; kind: string }>;

  const campania = filas[0];
  if (!campania) {
    return Response.json({ ok: false, error: "Esa campaña no existe." }, { status: 404 });
  }

  if (input.mensaje !== undefined) {
    const usados = [...input.mensaje.matchAll(/\{([^}]*)\}/g)].map((m) => m[1]);

    const invalido = usados.find((u) => !COMODINES.includes(u as (typeof COMODINES)[number]));
    if (invalido !== undefined) {
      return Response.json(
        {
          ok: false,
          error: `«{${invalido}}» no existe, y se le va a ver así al cliente. Los que podés usar son: {nombre}, {comercio}, {faltan} y {premio}.`,
          reason: "comodin_invalido",
        },
        { status: 400 }
      );
    }

    if (campania.kind !== "near_reward") {
      const fuera = usados.find((u) => SOLO_SELLOS.includes(u));
      if (fuera !== undefined) {
        return Response.json(
          {
            ok: false,
            error: `«{${fuera}}» sólo funciona en el aviso de "a un paso del premio". Acá le llegaría vacío o en cero.`,
            reason: "comodin_fuera_de_lugar",
          },
          { status: 400 }
        );
      }
    }
  }

  await sql()`
    update campaigns
       set message       = coalesce(${input.mensaje ?? null}, message),
           active        = coalesce(${input.activa ?? null}::boolean, active),
           inactive_days = coalesce(${input.dias ?? null}::int, inactive_days),
           stamps_left   = coalesce(${input.sellos ?? null}::int, stamps_left)
     where id = ${campania.id} and business_id = ${business.id}
  `;

  return Response.json({ ok: true });
}
