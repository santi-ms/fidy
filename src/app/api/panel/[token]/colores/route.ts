/**
 * Cambiar el color de la tarjeta.
 *
 *   PATCH /api/panel/{token}/colores   { color }
 *
 * Llega un solo color, el del fondo. El del texto se calcula y se guarda, para
 * que el cartel imprimible y la página del alta —que lo leen de la base— digan
 * lo mismo que el pase de Apple, que siempre lo calculó por su cuenta.
 *
 * Lo importante de este archivo es la línea que sube `hero_version`. Sin ella,
 * el comercio cambia el color, lo ve al instante en su panel, y sus clientes
 * siguen viendo la franja del color viejo hasta que sumen un sello. La razón es
 * la misma de siempre: Google cachea las imágenes por URL, y la dirección de la
 * grilla no dice nada del color con el que está dibujada.
 */

import { z } from "zod";
import { sql } from "@/lib/db";
import { comercioAutorizado } from "@/lib/panel-auth";
import { normalizarHex, textoLegible } from "@/lib/colores";
import { refrescarClase } from "@/lib/refrescar";

export const runtime = "nodejs";

const Body = z.object({
  color: z.string().min(4).max(7),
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
  } catch {
    return Response.json({ ok: false, error: "Elegí un color." }, { status: 400 });
  }

  const fondo = normalizarHex(input.color);
  if (!fondo) {
    return Response.json(
      { ok: false, error: "Ese color no es válido. Va en formato #RRGGBB." },
      { status: 400 }
    );
  }

  const texto = textoLegible(fondo);

  await sql()`
    update businesses
       set brand_color = ${fondo},
           text_color  = ${texto},
           -- Sube aunque no se toque la foto: la franja de sellos se dibuja con
           -- este color, así que cambiar el color cambia la imagen y la
           -- dirección tiene que cambiar con ella.
           hero_version = hero_version + 1
     where id = ${business.id}
  `;

  const { aviso } = await refrescarClase(business.id, "El color");

  return Response.json({ ok: true, fondo, texto, aviso });
}
