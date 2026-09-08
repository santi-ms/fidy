/**
 * Campañas automáticas.
 *
 *   POST /api/cron/campaigns
 *   Authorization: Bearer {CRON_SECRET}
 *
 * Corre una vez por día. Recorre los comercios activos y manda notificaciones a
 * la billetera de quienes cumplen cada regla:
 *
 *   · inactivos     — venían seguido y dejaron de venir
 *   · cumpleaños    — cumplen hoy
 *   · cerca         — les falta poco para el premio
 *
 * Tres cuidados que no son opcionales:
 *
 * 1. Google permite tres notificaciones por tarjeta cada 24 horas, sumando
 *    todos los mecanismos. Pasarse no da error: simplemente no llegan.
 * 2. La API tolera 20 llamadas por segundo. Un comercio con mil clientes las
 *    supera sin esfuerzo, así que se manda de a tandas.
 * 3. Cada envío queda registrado. Sin eso, un cron que se ejecuta dos veces le
 *    manda el mismo mensaje dos veces al mismo cliente, y eso hace que la gente
 *    saque la tarjeta de la billetera.
 */

import {
  sql,
  countRecentNotifications,
  queueNotification,
  markNotification,
  setCardMessage,
  bajarPlanesVencidos,
} from "@/lib/db";
import { serverEnv, hasGoogleWallet, hasAppleWallet } from "@/lib/env";
import * as google from "@/lib/google-wallet";
import { pushCardUpdate } from "@/lib/apple-push";
import { barrerIntentosViejos } from "@/lib/panel-auth";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Tandas y pausa, para no pasar el límite de 20 llamadas por segundo. */
const BATCH = 10;
const PAUSE_MS = 700;

interface Target {
  cardId: string;
  serial: string;
  message: string;
  header: string;
  kind: string;
  campaignId: string;
}

/**
 * Vercel invoca los cron con GET, no con POST, y manda el secreto en el header
 * `Authorization` por su cuenta cuando existe la variable CRON_SECRET. Se
 * aceptan los dos métodos: GET para el cron programado, POST para dispararlo a
 * mano desde la terminal.
 */
export async function GET(req: Request) {
  return run(req);
}

export async function POST(req: Request) {
  return run(req);
}

async function run(req: Request) {
  const auth = req.headers.get("authorization");
  if (auth !== `Bearer ${serverEnv.cronSecret}`) {
    return new Response("No autorizado", { status: 401 });
  }

  const started = Date.now();

  const targets = await findAllTargets();

  // Un cliente recibe un solo mensaje por corrida, aunque califique para varias
  // campañas. La primera que lo alcanza gana.
  const unique = new Map<string, Target>();
  for (const t of targets) if (!unique.has(t.cardId)) unique.set(t.cardId, t);

  const { sent, skipped, failed } = await deliver([...unique.values()]);

  await sql()`
    update campaigns set last_run_at = now(), sent_count = sent_count + 0
     where active and kind <> 'manual'
  `;

  // De paso, la limpieza que necesita el freno del login: sin esto la tabla
  // crece para siempre con direcciones que alguien tipeó mal una vez. No tiene
  // nada que ver con las campañas; está acá porque es el único proceso que ya
  // corre todos los días y no valía la pena un cron nuevo para un delete.
  const intentosBorrados = await barrerIntentosViejos();

  // Y los planes que se vencieron. El webhook de Mercado Pago sube el plan
  // cuando el pago se autoriza pero NO lo baja al cancelar, a propósito: el
  // comercio pagó hasta `paid_until`. Bajarlo es trabajo de acá, un día después
  // del vencimiento.
  const planesBajados = await bajarPlanesVencidos();
  if (planesBajados.length > 0) {
    console.info(`[planes] pasaron a gratis: ${planesBajados.join(", ")}`);
  }

  return Response.json({
    ok: true,
    ms: Date.now() - started,
    intentosBorrados,
    planesBajados: planesBajados.length,
    candidates: unique.size,
    sent,
    skipped,
    failed,
  });
}

/* -------------------------------------------------------------------------- */
/*  A quién le toca                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Una sola consulta resuelve las tres campañas.
 *
 * El filtro por cumpleaños compara mes y día en SQL, no el año, y se hace en la
 * base para no traerse todas las tarjetas del comercio a memoria.
 */
async function findAllTargets(): Promise<Target[]> {
  const rows = (await sql()`
    select
      c.id                          as card_id,
      c.serial                      as serial,
      c.stamps::int                 as stamps,
      cu.name                       as customer_name,
      b.name                        as business_name,
      p.reward_text                 as reward_text,
      coalesce(p.stamps_required, 10)::int as required,
      cp.id                         as campaign_id,
      cp.kind                       as kind,
      cp.message                    as message
    from cards c
    join programs   p  on p.id  = c.program_id
    join businesses b  on b.id  = p.business_id
    join customers  cu on cu.id = c.customer_id
    join campaigns  cp on cp.business_id = b.id
                      and cp.active
                      and cp.kind <> 'manual'
    where c.status = 'active'
      and p.active
      and b.status in ('trial','active')
      and (
        -- Dejaron de venir
        (cp.kind = 'inactive'
          and c.visits >= 2
          and c.last_visit_at is not null
          and c.last_visit_at < now() - (coalesce(cp.inactive_days, 30) || ' days')::interval)

        -- A uno o dos sellos del premio
        or (cp.kind = 'near_reward'
          and p.type = 'stamps'
          and c.stamps > 0
          and coalesce(p.stamps_required, 10) - c.stamps <= coalesce(cp.stamps_left, 2))

        -- Cumplen años hoy
        or (cp.kind = 'birthday'
          and cu.birthday is not null
          and extract(month from cu.birthday) = extract(month from now())
          and extract(day   from cu.birthday) = extract(day   from now()))
      )
      -- Y que no le hayamos mandado ESTA campaña hace poco.
      --
      -- Sin esto, el cron corre todos los días y la regla de "inactivo" sigue
      -- dando verdadera hasta que la persona vuelva: le llegaba "hace rato que
      -- no te vemos" todas las mañanas, indefinidamente. Es la forma más rápida
      -- de que alguien saque la tarjeta de la billetera, y encima el comercio
      -- ni se entera de que lo estamos haciendo en su nombre.
      --
      -- La ventana es por tipo: al que se fue se le insiste una vez por mes, al
      -- que está a un sello del premio una vez por semana, y el saludo de
      -- cumpleaños se cuida solo porque la fecha ocurre una vez al año.
      and not exists (
        select 1 from notifications n
         where n.card_id = c.id
           and n.campaign_id = cp.id
           and n.created_at >= now() - (
                 case cp.kind
                   when 'inactive'    then interval '30 days'
                   when 'near_reward' then interval '7 days'
                   else interval '2 days'
                 end)
      )
    order by
      case cp.kind
        when 'birthday'    then 1
        when 'near_reward' then 2
        else 3
      end
    limit 2000
  `) as Array<{
    card_id: string;
    serial: string;
    stamps: number;
    customer_name: string;
    business_name: string;
    reward_text: string | null;
    required: number;
    campaign_id: string;
    kind: string;
    message: string;
  }>;

  return rows.map((r) => {
    const firstName = (r.customer_name ?? "").split(" ")[0] || "Hola";
    const missing = Math.max(0, r.required - r.stamps);

    const message = r.message
      .replace(/\{nombre\}/g, firstName)
      .replace(/\{faltan\}/g, String(missing))
      .replace(/\{premio\}/g, r.reward_text ?? "tu premio")
      .replace(/\{comercio\}/g, r.business_name);

    return {
      cardId: r.card_id,
      serial: r.serial,
      message,
      header: r.business_name,
      kind: r.kind,
      campaignId: r.campaign_id,
    };
  });
}

/* -------------------------------------------------------------------------- */
/*  Envío                                                                      */
/* -------------------------------------------------------------------------- */

async function deliver(
  targets: Target[]
): Promise<{ sent: number; skipped: number; failed: number }> {
  let sent = 0;
  let skipped = 0;
  let failed = 0;

  // Sin ninguna billetera configurada no hay a dónde mandar nada. Salir acá
  // evita registrar envíos que nunca ocurrieron, que además consumirían el
  // cupo de tres notificaciones por tarjeta cada 24 horas sin que el cliente
  // reciba absolutamente nada.
  if (!hasGoogleWallet() && !hasAppleWallet()) {
    return { sent: 0, skipped: targets.length, failed: 0 };
  }

  for (let i = 0; i < targets.length; i += BATCH) {
    const batch = targets.slice(i, i + BATCH);

    await Promise.all(
      batch.map(async (t) => {
        // Tope de tres por tarjeta cada 24 horas: dejamos margen de uno para
        // los avisos de sello, que son los que el cliente realmente espera.
        const recent = await countRecentNotifications(t.cardId);
        if (recent >= 2) {
          skipped++;
          return;
        }

        const notificationId = await queueNotification({
          cardId: t.cardId,
          campaignId: t.campaignId,
          message: t.message,
        });

        try {
          if (hasGoogleWallet()) {
            await google.sendMessage(
              t.serial,
              t.header,
              t.message,
              `c-${t.kind}-${t.serial}-${new Date().toISOString().slice(0, 10)}`
            );
          }
          if (hasAppleWallet()) {
            // El orden importa: primero se escribe la frase en la tarjeta y
            // recién después se despierta el teléfono. Al revés, el iPhone
            // llega a buscar el pase antes de que haya cambiado nada y no
            // muestra ningún aviso.
            await setCardMessage(t.serial, t.message);
            await pushCardUpdate(t.serial);
          }

          await markNotification(notificationId, "sent");
          sent++;
        } catch (err) {
          await markNotification(notificationId, "failed", (err as Error).message);
          failed++;
        }
      })
    );

    if (i + BATCH < targets.length) {
      await new Promise((r) => setTimeout(r, PAUSE_MS));
    }
  }

  return { sent, skipped, failed };
}
