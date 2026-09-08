/**
 * Cambiar cuántos sellos pide el premio.
 *
 *   PATCH /api/panel/{token}/sellos   { cantidad }
 *
 * Es el cambio más delicado del panel, y no por el número: por las tarjetas que
 * ya están en la calle.
 *
 * Bajar el número deja tarjetas POR ENCIMA del nuevo tope. Una con 7 sellos en
 * un programa que ahora pide 5 mostraría "7 de 5 · te faltan 0", que es la
 * misma clase de mentira que estuvimos sacando de todos lados. Por eso el
 * cambio no es sólo un UPDATE: a esas tarjetas se les acredita el premio que ya
 * se ganaron y se les arrastra el resto, exactamente igual que si lo hubieran
 * completado sellando.
 *
 * Subirlo no rompe nada —los sellos siguen ahí, sólo hacen falta más— pero le
 * alarga el camino a gente que ya estaba cerca. Eso no se puede arreglar desde
 * acá; lo que sí se puede es que el comercio vea a cuántos les pasa antes de
 * apretar el botón, y de eso se encarga el panel.
 */

import { z } from "zod";
import { getActiveProgram, sql } from "@/lib/db";
import { comercioAutorizado } from "@/lib/panel-auth";
import { syncCard } from "@/lib/sync-card";
import { refrescarClase } from "@/lib/refrescar";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Cuántas tarjetas se refrescan en la billetera en el momento. */
const TOPE_REFRESCO = 60;

const Body = z.object({
  cantidad: z.number().int().min(2).max(40),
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
  if (!program || program.type !== "stamps") {
    return Response.json(
      { ok: false, error: "Esto es sólo para programas de sellos." },
      { status: 409 }
    );
  }

  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await req.json());
  } catch {
    return Response.json(
      { ok: false, error: "Tiene que ser un número entre 2 y 40." },
      { status: 400 }
    );
  }

  const antes = program.stamps_required ?? 10;
  const ahora = input.cantidad;

  if (antes === ahora) return Response.json({ ok: true, sinCambios: true });

  /* --- El cambio ---------------------------------------------------------- */

  await sql().transaction([
    sql()`update programs set stamps_required = ${ahora} where id = ${program.id}`,
    // La grilla se dibuja con esta cantidad: diez círculos no son cinco. Si la
    // dirección no cambia, Google sigue sirviendo la grilla vieja.
    sql()`update businesses set hero_version = hero_version + 1 where id = ${business.id}`,
  ]);

  /* --- Las tarjetas que quedaron pasadas ---------------------------------- */

  // `redeemed_count` sube por cada premio completo que ya tenían, y los sellos
  // quedan en el resto. Es la misma cuenta que hace `applyPurchase` cuando una
  // tarjeta se completa sellando, así que un cliente que tenía 12 sellos en un
  // programa que ahora pide 5 termina con 2 premios y 2 sellos, no con 12
  // sellos imposibles ni con la tarjeta en cero.
  let acreditadas: Array<{ serial: string }>;
  try {
    acreditadas = (await sql()`
      update cards
         set redeemed_count  = redeemed_count + (stamps / ${ahora})::int,
             stamps          = (stamps % ${ahora})::int,
             pass_updated_at = now()
       where program_id = ${program.id}
         and status = 'active'
         and stamps >= ${ahora}
       returning serial
    `) as Array<{ serial: string }>;
  } catch (err) {
    // El número ya cambió y las tarjetas quedaron pasadas: es el peor estado
    // posible, así que se vuelve atrás y se lo decimos con todas las letras en
    // vez de dejar un 500 sin cuerpo que el panel no sabe mostrar.
    console.error("[sellos] falló la reconciliación, se revierte:", err);
    await sql()`update programs set stamps_required = ${antes} where id = ${program.id}`;
    return Response.json(
      {
        ok: false,
        error: "No se pudo aplicar el cambio a las tarjetas que ya andan. Quedó todo como estaba.",
      },
      { status: 500 }
    );
  }

  /* --- Google ------------------------------------------------------------- */

  let aviso: string | null = null;

  // La clase lleva las condiciones escritas ("juntá 10 sellos").
  aviso = (await refrescarClase(business.id, "El cambio")).aviso;

  // Sólo se refrescan en el momento las tarjetas a las que les cambió el saldo:
  // son las que verían un número incoherente si esperaran. Las demás se ponen al
  // día solas en la próxima venta, que es cuando el cliente vuelve a mirar.
  const aRefrescar = acreditadas.slice(0, TOPE_REFRESCO);
  for (const c of aRefrescar) {
    try {
      await syncCard(c.serial, {
        notify: true,
        message: `¡Tenés un premio para canjear! Ahora el premio es cada ${ahora} sellos.`,
      });
    } catch (err) {
      console.error("[sellos] no se pudo refrescar", c.serial, err);
    }
  }

  if (acreditadas.length > TOPE_REFRESCO) {
    aviso =
      `Se acreditaron ${acreditadas.length} premios. Los primeros ${TOPE_REFRESCO} ya recibieron el aviso; ` +
      "el resto lo va a ver en su próxima compra.";
  }

  return Response.json({
    ok: true,
    antes,
    ahora,
    premiosAcreditados: acreditadas.length,
    aviso,
  });
}
