/**
 * Cambiar el tipo de programa de un comercio.
 *
 * La página de precios promete, en la primera línea de todos los planes, "los
 * seis tipos de programa, y los cambiás cuando quieras". Hasta hoy eso no se
 * podía hacer desde ningún lado: ni el comercio, ni nosotros, salvo con SQL.
 *
 * PERO SÓLO SE PUEDE MIENTRAS NO HAYA TARJETAS EMITIDAS, y el motivo no es
 * pereza: es un límite de Google que no se puede sortear.
 *
 * La clase de Google Wallet se llama `{comercio}-{tipo}`, así que cambiar el
 * tipo obliga a una clase nueva. Y una tarjeta ya emitida lleva el `classId`
 * adentro: Google no permite moverla a otra clase. Entonces, un comercio con
 * trescientas tarjetas que cambiara de sellos a puntos dejaría a esos
 * trescientos clientes con una tarjeta atada a un programa que ya no existe,
 * mostrando sellos que nadie va a canjear. La única salida sería que los
 * trescientos se dieran de alta de nuevo, uno por uno.
 *
 * El caso que sí importa, y que es el que pasa de verdad: el comercio recién
 * dado de alta que en dos días se da cuenta de que eligió mal. Ahí no hay
 * ninguna tarjeta y el cambio es limpio.
 *
 * Con tarjetas, esto se niega y explica por qué. Un comercio que igual quiera
 * cambiar tiene que hablar con una persona, porque la decisión —dejar a sus
 * clientes con una tarjeta muerta— no la puede tomar apretando un botón.
 */

import { sql } from "./db";
import type { Business, Program, ProgramType } from "./db";
import { campaniasPorDefecto, retryGoogleClass } from "./admin";

export const TIPOS: Array<{ id: ProgramType; nombre: string; explica: string }> = [
  { id: "stamps", nombre: "Sellos", explica: "Juntá 10 y llevate uno gratis" },
  { id: "points", nombre: "Puntos", explica: "Suma puntos por lo que gasta y los canjea" },
  { id: "discount", nombre: "Descuento por nivel", explica: "Cuanto más compra, más descuento" },
  { id: "cashback", nombre: "Cashback", explica: "Le devolvés un porcentaje para su próxima compra" },
  { id: "membership", nombre: "Abono mensual", explica: "Paga por mes y tiene consumos incluidos" },
  { id: "giftcard", nombre: "Gift card", explica: "Carga saldo y lo va gastando" },
];

/**
 * Los números con los que arranca cada tipo.
 *
 * Son los mismos que ofrece el panel al editarlos, así que un comercio que
 * cambia de tipo queda con un programa que ya funciona y después ajusta, en vez
 * de con un programa a medio llenar que no deja escanear.
 */
function valoresIniciales(tipo: ProgramType) {
  const nivelesPorDefecto = [
    { name: "Bienvenida", threshold: 0, value: 5 },
    { name: "Cliente fiel", threshold: 60000, value: 10 },
  ];

  return {
    stamps_required: tipo === "stamps" ? 10 : null,
    points_per_unit: tipo === "points" ? 0.01 : null,
    points_required: tipo === "points" ? 50 : null,
    tiers: tipo === "discount" || tipo === "cashback" ? nivelesPorDefecto : null,
    monthly_quota: tipo === "membership" ? 4 : null,
    initial_balance: tipo === "giftcard" ? 10000 : null,
  };
}

export interface Cambiable {
  puede: boolean;
  porQue?: string;
  /** Cuántas tarjetas hay emitidas. Es lo que decide. */
  tarjetas: number;
}

/** ¿Se puede cambiar el tipo, y si no, por qué? */
export async function sePuedeCambiar(programId: string): Promise<Cambiable> {
  const filas = (await sql()`
    select count(*)::int as n from cards where program_id = ${programId}
  `) as Array<{ n: number }>;
  const tarjetas = filas[0]?.n ?? 0;

  if (tarjetas > 0) {
    return {
      puede: false,
      tarjetas,
      porQue:
        `Ya emitiste ${tarjetas} ${tarjetas === 1 ? "tarjeta" : "tarjetas"}. ` +
        "Cambiar el tipo ahora dejaría esas tarjetas mostrando el programa viejo en el " +
        "celular de tus clientes, para siempre: Google no deja pasar una tarjeta ya " +
        "entregada de un programa a otro. Si igual lo necesitás, escribinos y lo vemos.",
    };
  }

  return { puede: true, tarjetas: 0 };
}

export interface Resultado {
  ok: boolean;
  error?: string;
  /** Si la clase de Google del tipo nuevo no se pudo crear en el momento. */
  aviso?: string | null;
}

/**
 * Cambia el tipo, y con él todo lo que colgaba del tipo viejo.
 *
 * No alcanza con tocar `programs.type`: los números del programa, las campañas
 * automáticas y la clase de Google se eligen por tipo. Dejar cualquiera de esos
 * tres con lo del tipo anterior deja al comercio con un programa que se
 * contradice a sí mismo — por ejemplo un cashback cuyos avisos le prometen
 * sellos a los clientes.
 */
export async function cambiarTipo(
  business: Business,
  program: Program,
  nuevo: ProgramType,
): Promise<Resultado> {
  if (nuevo === program.type) return { ok: true, aviso: null };

  const puede = await sePuedeCambiar(program.id);
  if (!puede.puede) return { ok: false, error: puede.porQue };

  const v = valoresIniciales(nuevo);

  // 1. El programa: el tipo y los números que le corresponden. Los del tipo
  //    viejo se ponen en null a propósito; si quedaran, el panel mostraría
  //    campos de un programa que ya no es este.
  //
  //    El `not exists` NO es decorativo y no reemplaza al chequeo de arriba:
  //    entre aquel conteo y este update pasa un viaje a la base, y el alta de
  //    clientes es pública —el QR está pegado al lado de la caja—. Alguien que
  //    se anote justo en ese hueco se llevaría una tarjeta atada a la clase
  //    vieja, que Google no deja mover nunca más. Preguntarlo acá adentro hace
  //    que la condición y el cambio sean el mismo acto.
  const cambiadas = (await sql()`
    update programs
       set type            = ${nuevo},
           stamps_required = ${v.stamps_required},
           points_per_unit = ${v.points_per_unit},
           points_required = ${v.points_required},
           tiers           = ${v.tiers ? JSON.stringify(v.tiers) : null}::jsonb,
           monthly_quota   = ${v.monthly_quota},
           initial_balance = ${v.initial_balance},
           updated_at      = now()
     where id = ${program.id}
       and not exists (select 1 from cards where program_id = ${program.id})
    returning id
  `) as unknown[];

  if (cambiadas.length === 0) {
    return {
      ok: false,
      error:
        "Justo mientras cambiabas el tipo se anotó un cliente nuevo, así que ya " +
        "hay una tarjeta emitida y el cambio se canceló. No se tocó nada.",
    };
  }

  // 2. Las campañas. Los textos por defecto se eligen por tipo: a un cliente de
  //    cashback no puede llegarle "te faltan 3 sellos". Se reemplazan por las
  //    del tipo nuevo, y se pierden los textos que el comercio hubiera editado,
  //    que es preferible a mandarle a sus clientes mensajes de otro programa.
  await sql()`delete from campaigns where program_id = ${program.id}`;
  for (const c of campaniasPorDefecto(nuevo)) {
    await sql()`
      insert into campaigns
        (business_id, program_id, name, message, kind, inactive_days, stamps_left, active)
      values
        (${business.id}, ${program.id}, ${c.name}, ${c.message}, ${c.kind},
         ${c.inactive_days}, ${c.stamps_left}, true)
    `;
  }

  // 3. La clase de Google del tipo nuevo. `retryGoogleClass` la crea y deja su
  //    id en el programa.
  //
  //    Ojo con lo que este paso NO hace: no toca `google_class_id` antes de
  //    intentar. La primera versión lo ponía en null junto con el tipo, y si
  //    Google no contestaba —diez segundos de timeout— el comercio quedaba con
  //    la columna vacía. Eso apaga el botón de Android en la tarjeta de todos
  //    sus clientes, y no se arregla solo: `refrescarClase` corta en seco
  //    cuando no hay clase, así que ninguno de los once endpoints del panel lo
  //    reintenta nunca. Dejando la clase vieja puesta, el botón sigue vivo y
  //    el próximo cambio en el panel reintenta la clase nueva.
  let aviso: string | null = null;
  try {
    await retryGoogleClass(business.id);
  } catch (err) {
    console.error("[tipo] no se pudo crear la clase de Google:", err);
    aviso =
      "El programa quedó cambiado, pero la tarjeta de Google todavía muestra el " +
      "programa anterior. Se pone al día sola la próxima vez que toques algo de " +
      "tu tarjeta; si en un rato sigue igual, escribinos.";
  }

  return { ok: true, aviso };
}
