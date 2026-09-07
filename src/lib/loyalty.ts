/**
 * La lógica del programa de fidelidad.
 *
 * Todo lo que decide qué pasa cuando un empleado escanea una tarjeta vive acá,
 * separado de la base de datos y de las APIs de wallet, para poder probarlo sin
 * red ni credenciales.
 */

import type { Card, Program, ProgramType, Tier } from "./db";

/* -------------------------------------------------------------------------- */
/*  Antifraude                                                                 */
/* -------------------------------------------------------------------------- */

export interface ScanGuardInput {
  program: Pick<Program, "type" | "min_minutes_between_scans" | "max_stamps_per_day">;
  /** Momento del último escaneo de esta tarjeta, si hubo. */
  lastScanAt: Date | null;
  /** Sellos ya sumados hoy a esta tarjeta. */
  stampsToday: number;
  now?: Date;
}

export type ScanGuardResult =
  | { ok: true }
  | { ok: false; reason: "too_soon"; minutesLeft: number }
  | { ok: false; reason: "daily_limit"; limit: number };

/**
 * Evita el fraude más común: el empleado que se sella su propia tarjeta veinte
 * veces, o el cliente que pide sello dos veces por la misma compra. Es
 * exactamente lo que la tarjeta de cartón no puede hacer, y por eso es un
 * argumento de venta, no un detalle técnico.
 *
 * CORRE SÓLO EN PROGRAMAS DE SELLOS, y eso no es un atajo. El fraude que este
 * control ataca existe porque el sello es un premio que se regala por presencia:
 * apretar el botón dos veces sale gratis. En los programas atados a plata
 * —puntos, cashback, descuento por nivel, gift card— cada operación corresponde
 * a un ticket real, y frenarla no evita ningún fraude: le borra plata al cliente.
 *
 * Aplicándolo a todos, una cafetería con cashback rechazaba la segunda compra
 * del día del mismo cliente —cosa normalísima— y le hacía perder el reintegro,
 * con un mensaje que encima hablaba de sellos.
 */
export function checkScanAllowed(input: ScanGuardInput): ScanGuardResult {
  const now = input.now ?? new Date();

  if (input.program.type !== "stamps") return { ok: true };

  if (input.stampsToday >= input.program.max_stamps_per_day) {
    return {
      ok: false,
      reason: "daily_limit",
      limit: input.program.max_stamps_per_day,
    };
  }

  if (input.lastScanAt) {
    const elapsedMin = (now.getTime() - input.lastScanAt.getTime()) / 60000;
    const required = input.program.min_minutes_between_scans;
    if (elapsedMin < required) {
      return {
        ok: false,
        reason: "too_soon",
        minutesLeft: Math.max(1, Math.ceil(required - elapsedMin)),
      };
    }
  }

  return { ok: true };
}

/**
 * Si el tipo de programa necesita el monto de la compra para hacer algo.
 *
 * En sellos y abono, el monto es opcional: se registra si el comercio lo tiene
 * a mano, pero el sello se da igual. En los otros cuatro, sin monto la
 * operación NO HACE NADA — cero puntos, cero cashback, el nivel no se mueve, la
 * gift card no se descuenta— y encima quema una notificación y deja al cliente
 * bloqueado por el antifraude. Es peor que rechazar el escaneo.
 */
export function necesitaMonto(type: ProgramType): boolean {
  return type === "points" || type === "cashback" || type === "discount" || type === "giftcard";
}

/* -------------------------------------------------------------------------- */
/*  Niveles (descuento y cashback)                                             */
/* -------------------------------------------------------------------------- */

/**
 * El nivel que le corresponde a un total acumulado.
 *
 * Devuelve null cuando todavía no llegó ni al primer umbral. Antes caía a
 * `?? sorted[0]`, o sea que le regalaba el nivel más bajo —y su descuento o su
 * porcentaje de cashback— a alguien que no había gastado nada. Si el comercio
 * quiere que todos arranquen con beneficio, para eso está cargar el primer
 * nivel con umbral cero, que es una decisión suya y no del código.
 */
export function resolveTier(tiers: Tier[] | null, total: number): Tier | null {
  if (!tiers || tiers.length === 0) return null;
  const sorted = [...tiers].sort((a, b) => a.threshold - b.threshold);
  let current: Tier | null = null;
  for (const t of sorted) {
    if (total >= t.threshold) current = t;
    else break;
  }
  return current;
}

/** Cuánto falta para el próximo nivel. null si ya está en el más alto. */
export function nextTierGap(
  tiers: Tier[] | null,
  total: number
): { tier: Tier; missing: number } | null {
  if (!tiers || tiers.length === 0) return null;
  const sorted = [...tiers].sort((a, b) => a.threshold - b.threshold);
  for (const t of sorted) {
    if (total < t.threshold) return { tier: t, missing: t.threshold - total };
  }
  return null;
}

/* -------------------------------------------------------------------------- */
/*  Aplicar un movimiento                                                      */
/* -------------------------------------------------------------------------- */

/** Dos decimales, que es lo que aguanta la columna numeric(14,2). */
/**
 * Plata como la escribe un argentino. Sin esto la cara del pase mostraba
 * "$50000": un numero de cinco cifras sin separador que hay que leer dos veces
 * para saber si son cincuenta mil o cinco mil. En una billetera, mirado de
 * reojo en la caja, eso es un error de lectura garantizado.
 */
const PESOS = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
export function pesos(n: number): string {
  return "$" + PESOS.format(Math.round(n));
}

function redondear(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Los puntos se muestran enteros cuando son enteros. "12 puntos" y no "12,00",
 * pero "0,9" y no "0" cuando la compra fue chica: el cliente tiene que ver que
 * algo sumó, aunque no llegue a un punto entero.
 */
function formatearPuntos(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, "").replace(".", ",");
}

export interface ApplyInput {
  card: Pick<Card, "stamps" | "points" | "balance" | "redeemed_count" | "total_spent">;
  program: Program;
  /** Cuántos sellos sumar (default 1 para programas de sellos). */
  stamps?: number;
  /** Monto de la compra en pesos, para puntos y cashback. */
  amount?: number;
  /**
   * Gastar el saldo en vez de acumularlo.
   *
   * El cashback sin canje es una promesa que no se cumple: el saldo subía para
   * siempre y no había forma de usarlo. Es la operación que cierra el círculo,
   * y la que el cliente espera cuando le dijeron "te devolvemos plata".
   */
  usarSaldo?: boolean;
  /** Canjear el premio de un programa de puntos. */
  canjear?: boolean;
  /**
   * Consumos ya usados este mes, antes de esta venta. Igual que en cardFace:
   * lo sabe la ruta que consulta la base, no esta funcion.
   */
  usadosMes?: number | null;
}

export interface ApplyResult {
  stamps: number;
  points: number;
  balance: number;
  redeemed_count: number;
  tier: string | null;
  /** Se completó la tarjeta y corresponde premio. */
  rewardEarned: boolean;
  /** Texto corto para mostrarle al empleado y al cliente. */
  message: string;
}

/**
 * Aplica una compra a una tarjeta y devuelve el nuevo estado.
 * Función pura: no toca la base ni la red.
 */
export function applyPurchase(input: ApplyInput): ApplyResult {
  const { card, program } = input;
  const amount = input.amount ?? 0;

  let stamps = card.stamps;
  let points = Number(card.points);
  let balance = Number(card.balance);
  let redeemed = card.redeemed_count;
  let rewardEarned = false;
  let message = "";

  switch (program.type) {
    case "stamps": {
      const required = program.stamps_required ?? 10;
      stamps += input.stamps ?? 1;

      if (stamps >= required) {
        // La tarjeta se completa: se otorga el premio y vuelve a empezar,
        // arrastrando los sellos sobrantes para no regalarle nada a nadie
        // ni quitarle un sello al cliente.
        const rewards = Math.floor(stamps / required);
        stamps = stamps % required;
        redeemed += rewards;
        rewardEarned = true;
        message =
          rewards === 1
            ? `¡Premio! ${program.reward_text ?? "Recompensa disponible"}`
            : `¡${rewards} premios! ${program.reward_text ?? ""}`.trim();
      } else {
        const left = required - stamps;
        message = left === 1 ? "Te falta 1 sello" : `Te faltan ${left} sellos`;
      }
      break;
    }

    case "points": {
      /*
       * El canje.
       *
       * Faltaba entero: el cliente acumulaba puntos para siempre y no había
       * ninguna forma de gastarlos. Un programa de puntos donde los puntos no
       * se canjean no es un programa de fidelidad, es un contador.
       *
       * Se descuenta el costo del premio y se arrastra el resto, igual que los
       * sellos: quien tiene 130 puntos y el premio cuesta 50 se lleva uno y le
       * quedan 80. No se vacía la cuenta.
       */
      if (input.canjear) {
        const costo = Number(program.points_required ?? 0);
        if (costo > 0 && points >= costo) {
          points = redondear(points - costo);
          redeemed += 1;
          rewardEarned = true;
          message = `¡${program.reward_text ?? "Premio"}! Le quedan ${formatearPuntos(points)} puntos`;
        } else {
          message = `Le faltan puntos: tiene ${formatearPuntos(points)} y hacen falta ${formatearPuntos(costo)}`;
        }
        break;
      }

      // La fracción NO se tira. Con una tasa de "1 punto cada $100" —o sea
      // 0,01— redondear para abajo en cada compra hacía que todo ticket menor a
      // $100 sumara cero: el cliente compraba diez veces $90 y seguía en cero,
      // habiendo gastado $900. La columna es numeric(14,2), así que el saldo
      // guarda los centavos de punto y sólo se muestra redondeado.
      const rate = Number(program.points_per_unit ?? 1);
      const ganados = redondear(amount * rate);
      points = redondear(points + ganados);
      message = `+${formatearPuntos(ganados)} puntos · total ${formatearPuntos(points)}`;
      break;
    }

    case "cashback": {
      if (input.usarSaldo) {
        const usado = Math.min(amount, balance);
        balance = redondear(balance - usado);
        message = `Usó ${pesos(usado)} de su saldo · le quedan ${pesos(balance)}`;
        break;
      }
      const total = Number(card.total_spent) + amount;
      const tier = resolveTier(program.tiers, total);
      const pct = tier?.value ?? 0;
      const back = Math.round((amount * pct) / 100);
      balance = redondear(balance + back);
      message =
        pct > 0
          ? `+${pesos(back)} de cashback (${pct}%) · saldo ${pesos(balance)}`
          : `Visita registrada · saldo ${pesos(balance)}`;
      break;
    }

    case "discount": {
      const total = Number(card.total_spent) + amount;
      const tier = resolveTier(program.tiers, total);
      message = tier
        ? `Nivel ${tier.name} · ${tier.value}% de descuento`
        : "Visita registrada";
      break;
    }

    case "giftcard": {
      // Una compra descuenta del saldo.
      balance = Math.max(0, balance - amount);
      message = `Saldo restante ${pesos(balance)}`;
      break;
    }

    case "membership": {
      redeemed += 1;
      const quota = program.monthly_quota ?? 0;
      // Con `redeemed` el mensaje decia "Consumo 14 de 4": el acumulado de
      // toda la vida contra el cupo del mes. Lo que hay que contar es lo
      // usado en el mes en curso mas esta venta.
      const delMes = input.usadosMes == null ? null : input.usadosMes + 1;
      message =
        quota && delMes != null
          ? `Consumo ${delMes} de ${quota} este mes`
          : quota
            ? `Consumo registrado · hasta ${quota} por mes`
            : `Consumo registrado`;
      break;
    }
  }

  const newTotal = Number(card.total_spent) + amount;
  const tierNow =
    program.type === "discount" || program.type === "cashback"
      ? (resolveTier(program.tiers, newTotal)?.name ?? null)
      : null;

  return {
    stamps,
    points,
    balance,
    redeemed_count: redeemed,
    tier: tierNow,
    rewardEarned,
    message,
  };
}

/* -------------------------------------------------------------------------- */
/*  Textos de la tarjeta                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Lo que se muestra en la cara del pase. Devuelve etiquetas y valores cortos
 * porque tanto Apple como Google truncan sin piedad: un campo de tarjeta tiene
 * lugar para unos 15 caracteres antes de recortar.
 */
export function cardFace(
  card: Card,
  program: Program,
  /**
   * Consumos del mes en curso. Sólo lo usa membresía, y sólo lo sabe quien
   * puede consultar la base, así que entra por parámetro en vez de calcularse
   * acá: esta funcion es pura y los tests la corren sin tocar Postgres.
   */
  usadosMes?: number | null
) {
  switch (program.type) {
    case "stamps": {
      const required = program.stamps_required ?? 10;
      const left = Math.max(0, required - card.stamps);
      return {
        primaryLabel: "Sellos",
        primaryValue: `${card.stamps} de ${required}`,
        secondaryLabel: "Te faltan",
        // No hay rama de "¡Premio!" acá a propósito: applyPurchase aplica el
        // módulo antes de guardar, así que los sellos nunca quedan en el tope
        // y este valor nunca sería cero. La celebración va en el mensaje del
        // movimiento, que es lo que el cliente lee en la notificación.
        secondaryValue: String(left),
        progress: card.stamps / required,
      };
    }
    case "points":
      return {
        primaryLabel: "Puntos",
        primaryValue: String(Math.floor(Number(card.points))),
        secondaryLabel: "Premio",
        secondaryValue: program.reward_text ?? "—",
        progress: 0,
      };
    case "cashback": {
      // El nivel se CALCULA sobre lo gastado, no se lee de `card.tier`.
      // `card.tier` recien se escribe en el primer escaneo, asi que una tarjeta
      // recien emitida de un programa cuyo primer escalon arranca en cero
      // mostraba "para el primer nivel $50.000" teniendo ya el 3% desde la
      // primera compra: le decia al cliente que no tiene un beneficio que si
      // tiene. Descuento ya lo calculaba asi; esto los deja iguales.
      const nivelCb = resolveTier(program.tiers, Number(card.total_spent));
      const faltaCb = nextTierGap(program.tiers, Number(card.total_spent));
      return {
        primaryLabel: "Saldo",
        primaryValue: pesos(Number(card.balance)),
        secondaryLabel: nivelCb ? "Nivel" : faltaCb ? "Primer nivel desde" : "Nivel",
        secondaryValue: nivelCb ? nivelCb.name : faltaCb ? pesos(faltaCb.missing) : "—",
        progress: 0,
      };
    }
    case "discount": {
      const nivel = resolveTier(program.tiers, Number(card.total_spent));
      const falta = nextTierGap(program.tiers, Number(card.total_spent));
      return {
        primaryLabel: "Descuento",
        primaryValue: `${nivel?.value ?? 0}%`,
        secondaryLabel: nivel ? "Nivel" : falta ? "Te falta gastar" : "Nivel",
        secondaryValue: nivel ? nivel.name : falta ? pesos(falta.missing) : "—",
        progress: 0,
      };
    }
    case "giftcard":
      return {
        primaryLabel: "Saldo",
        primaryValue: pesos(Number(card.balance)),
        secondaryLabel: "Tarjeta",
        secondaryValue: card.serial,
        progress: 0,
      };
    case "membership": {
      // `redeemed_count` es el acumulado de toda la vida y no lo reinicia
      // nadie. Mostrarlo contra el cupo mensual daba "Usados 7/4": un numero
      // imposible, justo en la pantalla que el socio mira para saber si le
      // queda algo. Sin el dato del mes se muestra el cupo a secas, que es
      // cierto siempre.
      const cupo = program.monthly_quota;
      return {
        primaryLabel: "Plan",
        primaryValue: program.name,
        secondaryLabel: cupo ? "Este mes" : "Consumos",
        secondaryValue:
          cupo == null
            ? String(card.redeemed_count)
            : usadosMes == null
              ? `hasta ${cupo}`
              : `${usadosMes} de ${cupo}`,
        progress: cupo && usadosMes != null ? Math.min(1, usadosMes / cupo) : 0,
      };
    }
  }
}

/**
 * El mensaje que aparece en la pantalla bloqueada cuando la tarjeta cambia.
 * Apple lo toma del changeMessage del campo; Google, del array de mensajes.
 * Corto y en segunda persona: lo lee alguien caminando por la calle.
 */
export function pushMessage(result: ApplyResult, program: Program): string {
  if (result.rewardEarned) {
    return `¡Ganaste ${program.reward_text ?? "tu premio"}! Canjealo en tu próxima visita.`;
  }
  return result.message;
}
