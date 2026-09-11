/**
 * Registrar una compra.
 *
 *   POST /api/scan   { serial, staffPin?, amount? }
 *
 * Es lo que ocurre cuando el empleado escanea el QR del cliente. El orden
 * importa: primero se registra el movimiento en la base, y recién después se
 * avisa a las billeteras. Si Google o Apple están caídos, el sello igual quedó
 * asentado, porque la compra existió.
 */

import { z } from "zod";
import {
  loadCardContext,
  businessRequiresPin,
  countStampsToday,
  countConsumosDelMes,
  updateCardState,
  insertTransaction,
  operacionRegistrada,
} from "@/lib/db";
import { applyPurchase, checkScanAllowed, pushMessage, necesitaMonto, pesos } from "@/lib/loyalty";
import { syncCard } from "@/lib/sync-card";
import { anotarPremios, premiosPendientes } from "@/lib/premios";
import { validarPinDelMostrador } from "@/lib/pin-mostrador";

export const runtime = "nodejs";

const Body = z.object({
  serial: z.string().min(4).max(64),
  staffPin: z.string().max(16).optional(),
  amount: z.number().nonnegative().max(100_000_000).optional(),
  /** Sumar más de un sello de una (compras grandes). */
  stamps: z.number().int().min(1).max(20).optional(),
  /** Gastar el saldo del cashback en vez de acumularlo. */
  usarSaldo: z.boolean().optional(),
  /** Canjear el premio de un programa de puntos. */
  canjear: z.boolean().optional(),
  /**
   * El número de esta venta, puesto por el escáner. Si reintenta por un corte
   * de conexión manda el mismo, y la venta no se registra dos veces.
   */
  operacion: z.string().min(8).max(64).optional(),
});

export async function POST(req: Request) {
  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await req.json());
  } catch {
    return Response.json({ ok: false, error: "Datos inválidos." }, { status: 400 });
  }

  const serial = input.serial.trim().toUpperCase();
  const ctx = await loadCardContext(serial);

  if (!ctx) {
    return Response.json({ ok: false, error: "Esa tarjeta no existe." }, { status: 404 });
  }

  if (ctx.card.status !== "active") {
    return Response.json(
      { ok: false, error: "La tarjeta está bloqueada." },
      { status: 409 }
    );
  }

  /* --- Quién escanea ----------------------------------------------------- */

  // Si el comercio tiene empleados cargados, el PIN es obligatorio: sin eso
  // "quién lo cargó" queda en blanco y el control antifraude que le vendemos
  // al dueño no tiene respaldo en ningún lado.
  let staffId: string | null = null;
  const pidePin = await businessRequiresPin(ctx.business.id);

  if (input.staffPin) {
    const pin = await validarPinDelMostrador(ctx.business.id, input.staffPin);
    if (!pin.ok) {
      return Response.json(
        { ok: false, error: pin.error, reason: pin.reason },
        { status: pin.status }
      );
    }
    staffId = pin.staffId;
  } else if (pidePin) {
    return Response.json(
      { ok: false, error: "Decinos quién está atendiendo.", reason: "pin_required" },
      { status: 403 }
    );
  }

  /* --- ¿Esta venta ya está? ---------------------------------------------- */

  /*
   * Va después del PIN a propósito: contestar "ya estaba registrada" también es
   * información, y no se le da a quien no tiene el PIN.
   *
   * Se contesta como un éxito, no como un error, porque para el empleado lo es:
   * la venta que quiso registrar está registrada. Un cartel rojo lo haría
   * dudar y probar por tercera vez con otro número, que es justo lo que no
   * queremos. El texto sí dice que ya estaba, para que no piense que cobró dos.
   *
   * Queda una ventana: dos pedidos con el mismo número que lleguen a la vez,
   * antes de que ninguno haya insertado su movimiento. El escáner no lo hace
   * —no manda uno nuevo mientras el anterior está en vuelo— y el índice único
   * hace que el segundo movimiento no se inserte. No se cierra del todo acá
   * porque cerrarla bien es una reserva previa con su propia limpieza, y el
   * caso real es el reintento a los tres segundos, no a los tres milisegundos.
   */
  if (input.operacion) {
    const previa = await operacionRegistrada(ctx.card.id, input.operacion);
    if (previa) {
      const fresco = (await loadCardContext(serial)) ?? ctx;
      const pendientes =
        fresco.program.type === "stamps" ? await premiosPendientes(fresco.card.id) : 0;
      return Response.json({
        ok: true,
        repetida: true,
        premiosPendientes: pendientes,
        message:
          previa.amount_ars != null
            ? `Esta venta de ${pesos(previa.amount_ars)} ya estaba registrada. No se cobró dos veces.`
            : "Esta venta ya estaba registrada. No se sumó dos veces.",
        rewardEarned: false,
        customer: fresco.customer.name,
        business: fresco.business.name,
        stamps: fresco.card.stamps,
        stampsRequired: fresco.program.stamps_required,
        points: Number(fresco.card.points),
        balance: Number(fresco.card.balance),
        tier: fresco.card.tier,
        sync: null,
      });
    }
  }

  /* --- Monto ------------------------------------------------------------- */

  // Sin monto, cuatro de los seis tipos no hacen nada: no acreditan puntos, no
  // devuelven cashback, no mueven el nivel y no descuentan saldo. Antes el
  // escaneo salía "ok", quemaba una notificación que no decía nada y encima
  // dejaba la tarjeta bloqueada media hora por el antifraude, así que el
  // empleado no podía ni corregirlo.
  // El canje de puntos es la excepción: no es una compra, es gastar lo que ya
  // acumuló, así que no hay monto que pedir.
  const esCanjeDePuntos = ctx.program.type === "points" && input.canjear === true;

  if (
    necesitaMonto(ctx.program.type) &&
    !esCanjeDePuntos &&
    !(input.amount && input.amount > 0)
  ) {
    return Response.json(
      {
        ok: false,
        error:
          ctx.program.type === "giftcard"
            ? "Poné cuánto va a descontar de la gift card."
            : "Este programa necesita el monto de la compra para calcular lo que le corresponde.",
        reason: "falta_monto",
      },
      { status: 400 }
    );
  }

  /* --- Topes propios de cada tipo ---------------------------------------- */

  // El abono tiene un cupo mensual y hasta ahora no frenaba nada: la cara del
  // pase decía "Consumo 7 de 4" y el cliente seguía consumiendo gratis. El
  // conteo va contra los movimientos del mes en curso, no contra
  // `redeemed_count`, que es acumulado de toda la vida y no lo reinicia nadie.
  // Se guarda fuera del `if` porque tambien alimenta el mensaje de la tarjeta:
  // sin este numero el pase muestra el acumulado de toda la vida.
  let usadosMes: number | null = null;

  if (ctx.program.type === "membership" && ctx.program.monthly_quota) {
    const usados = await countConsumosDelMes(ctx.card.id);
    usadosMes = usados;
    if (usados >= ctx.program.monthly_quota) {
      return Response.json(
        {
          ok: false,
          error: `Ya usó los ${ctx.program.monthly_quota} consumos de este mes. El cupo se renueva el día 1.`,
          reason: "cupo_mensual",
        },
        { status: 409 }
      );
    }
  }

  // Igual que la gift card: no se puede usar más saldo del que hay.
  if (
    ctx.program.type === "cashback" &&
    input.usarSaldo &&
    (input.amount ?? 0) > Number(ctx.card.balance)
  ) {
    return Response.json(
      {
        ok: false,
        error: `Tiene ${pesos(Number(ctx.card.balance))} de saldo y querés usar ${pesos(input.amount ?? 0)}.`,
        reason: "saldo_insuficiente",
        balance: Number(ctx.card.balance),
      },
      { status: 409 }
    );
  }

  // La gift card descontaba en silencio hasta cero: si el saldo era $800 y la
  // compra $2.000, el cliente se llevaba $2.000 pagando $800 y nadie se
  // enteraba. Ahora se rechaza y se le dice al empleado cuánto hay.
  if (ctx.program.type === "giftcard" && (input.amount ?? 0) > Number(ctx.card.balance)) {
    return Response.json(
      {
        ok: false,
        error: `No alcanza: la tarjeta tiene ${pesos(Number(ctx.card.balance))} y la compra es de ${pesos(input.amount ?? 0)}.`,
        reason: "saldo_insuficiente",
        balance: Number(ctx.card.balance),
      },
      { status: 409 }
    );
  }

  /* --- Antifraude -------------------------------------------------------- */

  const stampsToday = await countStampsToday(ctx.card.id);

  const guard = checkScanAllowed({
    program: ctx.program,
    lastScanAt: ctx.card.last_visit_at ? new Date(ctx.card.last_visit_at) : null,
    stampsToday,
  });

  if (!guard.ok) {
    const error =
      guard.reason === "too_soon"
        ? `Esta tarjeta ya sumó hace poco. Podés volver a sellarla en ${guard.minutesLeft} minutos.`
        : `Esta tarjeta llegó al límite de ${guard.limit} sellos por día.`;
    return Response.json({ ok: false, error, reason: guard.reason }, { status: 429 });
  }

  /* --- Aplicar ----------------------------------------------------------- */

  const amount = input.amount ?? 0;
  const gastaSaldo = ctx.program.type === "giftcard" || Boolean(input.usarSaldo);

  // Se calcula, se intenta guardar, y si alguien escribió en el medio se
  // recalcula sobre lo que quedó. Sin este ciclo, dos escaneos simultáneos
  // —dos clientes apurados, o la cámara disparando dos veces el mismo QR—
  // leían los mismos sellos, calculaban lo mismo y el segundo pisaba al
  // primero: dos compras, un solo sello, y el historial de movimientos dejando
  // de cuadrar contra el saldo.
  let card = ctx.card;
  let applied = applyPurchase({
    card,
    program: ctx.program,
    amount: input.amount,
    stamps: input.stamps,
    usarSaldo: input.usarSaldo,
    canjear: input.canjear,
    usadosMes,
  });
  let message = pushMessage(applied, ctx.program);

  for (let intento = 0; ; intento++) {
    let guardado: boolean;
    try {
      guardado = await updateCardState(
        card.id,
        {
          stamps: applied.stamps,
          points: applied.points,
          balance: applied.balance,
          tier: applied.tier,
          redeemed_count: applied.redeemed_count,
          visits: card.visits + 1,
          total_spent: Number(card.total_spent) + amount,
          message,
        },
        card.visits
      );
    } catch (err) {
      console.error("[scan] no se pudo actualizar la tarjeta:", err);
      return Response.json(
        { ok: false, error: "No se pudo registrar. Probá de nuevo." },
        { status: 500 }
      );
    }

    if (guardado) break;

    if (intento >= 2) {
      // Tres choques seguidos no es concurrencia normal: es alguien apretando
      // el botón a repetición o la cámara leyendo el mismo código en bucle.
      return Response.json(
        { ok: false, error: "Se registró otra venta al mismo tiempo. Probá de nuevo.", reason: "choque" },
        { status: 409 }
      );
    }

    const fresco = await loadCardContext(serial);
    if (!fresco) {
      return Response.json({ ok: false, error: "Esa tarjeta no existe." }, { status: 404 });
    }
    card = fresco.card;
    applied = applyPurchase({
    card,
    program: ctx.program,
    amount: input.amount,
    stamps: input.stamps,
    usarSaldo: input.usarSaldo,
    canjear: input.canjear,
    usadosMes,
  });
    message = pushMessage(applied, ctx.program);
  }

  const rewardsNow = applied.redeemed_count - card.redeemed_count;
  const stampsAdded = ctx.program.type === "stamps" ? (input.stamps ?? 1) : 0;

  // El movimiento registra los sellos SUMADOS, no la diferencia neta contra el
  // estado anterior. Si la tarjeta se completó y volvió a cero, la diferencia
  // neta sería negativa y el historial mostraría que el cliente perdió sellos
  // el día que ganó el premio. El consumo se asienta aparte, como canje.
  await insertTransaction({
    cardId: card.id,
    businessId: ctx.business.id,
    staffId,
    kind: gastaSaldo ? "spend" : ctx.program.type === "stamps" ? "stamp" : "points",
    deltaStamps: stampsAdded,
    deltaPoints: applied.points - Number(card.points),
    deltaBalance: applied.balance - Number(card.balance),
    amountArs: input.amount ?? null,
    operacion: input.operacion ?? null,
  });

  // El canje va en su propio movimiento, para poder contar los premios
  // entregados sin inferirlos. Con el delta negativo, la suma de todos los
  // movimientos de una tarjeta da exactamente su saldo de sellos.
  //
  // Sólo para sellos: en el abono mensual, `redeemed_count` cuenta consumos del
  // cupo, no premios, así que esta rama insertaba un canje de -10 sellos en
  // cada corte de pelo. La tarjeta no tenía sellos, y el panel contaba esos
  // consumos como premios entregados.
  if (rewardsNow > 0 && ctx.program.type === "stamps") {
    const required = ctx.program.stamps_required ?? 10;
    await insertTransaction({
      cardId: card.id,
      businessId: ctx.business.id,
      staffId,
      kind: "redeem",
      deltaStamps: -required * rewardsNow,
      note: ctx.program.reward_text ?? null,
    });

    // Y el premio en el libro, que es otra cosa que el movimiento.
    //
    // El movimiento dice "esta tarjeta volvió a cero porque se completó". El
    // premio dice "esta persona tiene un café a favor y todavía no se lo
    // llevó". Lo segundo es lo que hay que poder contestar el sábado cuando el
    // cliente vuelve a buscarlo.
    await anotarPremios({
      businessId: ctx.business.id,
      programId: ctx.program.id,
      cardId: card.id,
      rewardText: ctx.program.reward_text ?? "el premio",
      cuantos: rewardsNow,
      kind: "premio",
    });
  }

  /* --- El libro de beneficios, para los otros cinco tipos ----------------- */

  /*
   * Todo lo que el comercio acaba de regalar queda anotado con su valor.
   *
   * Es la diferencia entre saber cuántas veces vendió y saber cuánto le costó
   * vender así. Un local de descuento por nivel puede estar dando 15% a media
   * clientela sin que ningún número se lo diga; después mira su caja, ve que no
   * cierra, y no tiene forma de relacionarlo con el programa.
   *
   * Nacen entregados: a diferencia del premio de sellos, estos se usaron en
   * esta misma venta y no quedan esperando a nadie.
   */
  const monto = input.amount ?? 0;

  if (ctx.program.type === "points" && rewardsNow > 0) {
    // Un canje de puntos SÍ es como el premio de sellos —se lleva algo— pero
    // se entrega en el acto, porque el cliente lo pidió en el mostrador.
    await anotarPremios({
      businessId: ctx.business.id,
      programId: ctx.program.id,
      cardId: card.id,
      rewardText: ctx.program.reward_text ?? "el premio",
      cuantos: rewardsNow,
      kind: "puntos",
      yaEntregado: true,
      note: `Canjeó ${Number(ctx.program.points_required ?? 0)} puntos`,
    });
  }

  if (ctx.program.type === "cashback" && gastaSaldo) {
    const usado = Math.min(monto, Number(card.balance));
    await anotarPremios({
      businessId: ctx.business.id,
      programId: ctx.program.id,
      cardId: card.id,
      rewardText: `Usó ${pesos(usado)} de su saldo`,
      cuantos: 1,
      kind: "cashback",
      yaEntregado: true,
      valorArs: usado,
    });
  }

  if (ctx.program.type === "giftcard" && monto > 0) {
    await anotarPremios({
      businessId: ctx.business.id,
      programId: ctx.program.id,
      cardId: card.id,
      rewardText: `Gastó ${pesos(monto)} de su gift card`,
      cuantos: 1,
      kind: "giftcard",
      yaEntregado: true,
      valorArs: monto,
    });
  }

  // El descuento por nivel es el que más falta hacía. La app le dice al
  // empleado "10% de descuento" y el empleado lo aplica a mano en la caja: sin
  // esto, ese porcentaje no quedaba anotado en ningún lado y era plata que
  // salía sin dejar rastro.
  if (ctx.program.type === "discount" && monto > 0 && applied.tier) {
    const nivel = (ctx.program.tiers ?? []).find((t) => t.name === applied.tier);
    const pct = nivel?.value ?? 0;
    if (pct > 0) {
      await anotarPremios({
        businessId: ctx.business.id,
        programId: ctx.program.id,
        cardId: card.id,
        rewardText: `${pct}% sobre ${pesos(monto)}`,
        cuantos: 1,
        kind: "descuento",
        yaEntregado: true,
        valorArs: Math.round((monto * pct) / 100),
      });
    }
  }

  if (ctx.program.type === "membership" && rewardsNow > 0) {
    await anotarPremios({
      businessId: ctx.business.id,
      programId: ctx.program.id,
      cardId: card.id,
      rewardText: ctx.program.reward_text ?? "un consumo del abono",
      cuantos: rewardsNow,
      kind: "consumo",
      yaEntregado: true,
    });
  }

  /* --- Billeteras -------------------------------------------------------- */

  const fresh = await loadCardContext(serial);
  const sync = fresh
    ? await syncCard(fresh, { notify: true, message })
    : { google: "error" as const, apple: "error" as const, errors: ["recarga fallida"] };

  // Los premios sin entregar de esta tarjeta, después de aplicar la venta. Es
  // lo que el mostrador necesita saber: no "ganó uno recién" sino "tiene tantos
  // a favor, contando los de las semanas anteriores".
  const pendientes =
    ctx.program.type === "stamps" ? await premiosPendientes(card.id) : 0;

  return Response.json({
    ok: true,
    premiosPendientes: pendientes,
    message: applied.message,
    rewardEarned: applied.rewardEarned,
    customer: ctx.customer.name,
    // De que comercio es la tarjeta. El escaner es uno solo para toda la
    // cartera, asi que sin esto el empleado no tiene forma de darse cuenta de
    // que escaneo la tarjeta equivocada: el mensaje de exito se ve igual.
    business: ctx.business.name,
    stamps: applied.stamps,
    stampsRequired: ctx.program.stamps_required,
    points: applied.points,
    balance: applied.balance,
    tier: applied.tier,
    sync,
  });
}
