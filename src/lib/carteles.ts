/**
 * Carteles con código propio: el QR impreso que se puede reasignar.
 *
 * Un "cartel" acá es una pieza física —el acrílico del mostrador, el sticker
 * NFC pegado atrás— identificada por un código corto que va impreso adentro
 * del QR: fidy.com.ar/q/K7M3PQ.
 *
 * La diferencia con el QR de siempre (/alta/{slug}) es de quién es. El de
 * siempre nace casado con un comercio, así que hay que saber a quién va antes
 * de mandarlo a imprimir, y cuando ese local cierra el acrílico va a la basura.
 * Éste nace sin dueño: se imprime una tanda, se asigna cuando se vende, y se
 * reasigna cuando hace falta.
 *
 * Los dos conviven a propósito. El QR con slug sigue funcionando y sigue siendo
 * el que sirve la página del cartel imprimible: para un comercio que imprime su
 * propio cartel en papel, el código corto es una vuelta de más.
 */

import { customAlphabet } from "nanoid";
import { sql } from "./db";
import type { Business } from "./db";

/**
 * El mismo alfabeto que los seriales: sin 0/O ni 1/I/L.
 *
 * El código termina dictándose por teléfono ("¿cuál te mandé? el K7M3PQ") y
 * tipeándose a mano cuando alguien quiere probar el link sin escanear. Cada
 * carácter que se puede confundir es una llamada.
 */
const ALFABETO = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/**
 * Seis caracteres: mil millones de combinaciones.
 *
 * No es un secreto y no hace falta que lo sea: quien escanea el cartel del
 * mostrador ve la misma página que quien escanea el QR de siempre, que es
 * pública. Seis alcanza de sobra para que nadie tropiece con uno ajeno
 * probando, y mantiene la dirección corta, que es lo que achica el QR.
 */
const nanoCodigo = customAlphabet(ALFABETO, 6);

export interface Cartel {
  codigo: string;
  business_id: string | null;
  nota: string | null;
  escaneos: number;
  primer_escaneo_at: string | null;
  ultimo_escaneo_at: string | null;
  asignado_at: string | null;
  created_at: string;
}

export interface CartelConComercio extends Cartel {
  /** Null mientras no esté asignado. */
  slug: string | null;
  nombre: string | null;
  /** Cuántas altas hubo en ese comercio desde que se le asignó este cartel. */
  altas_desde: number;
}

/** Normaliza lo que llegó por la URL. El alfabeto es en mayúsculas. */
export function normalizarCodigo(bruto: string): string | null {
  const limpio = bruto.trim().toUpperCase();
  if (!/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4,12}$/.test(limpio)) return null;
  return limpio;
}

/* -------------------------------------------------------------------------- */
/*  Crear                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Fabrica códigos nuevos, sin dueño.
 *
 * Se insertan de a uno y se reintenta ante una colisión de clave. Con mil
 * millones de combinaciones y unos cientos de carteles, chocar es casi
 * imposible; el reintento está porque "casi" no es "nunca" y porque el costo
 * de equivocarse acá es que dos acrílicos distintos manden al mismo lado.
 */
export async function crearCarteles(cuantos: number, nota?: string): Promise<string[]> {
  const pedidos = Math.min(200, Math.max(1, Math.floor(cuantos)));
  const hechos: string[] = [];

  for (let i = 0; i < pedidos; i++) {
    let puesto = false;
    for (let intento = 0; intento < 5 && !puesto; intento++) {
      const codigo = nanoCodigo();
      const filas = (await sql()`
        insert into carteles (codigo, nota)
        values (${codigo}, ${nota?.trim() || null})
        on conflict (codigo) do nothing
        returning codigo
      `) as Array<{ codigo: string }>;
      if (filas.length > 0) {
        hechos.push(filas[0].codigo);
        puesto = true;
      }
    }
    if (!puesto) throw new Error("No pude generar un código libre después de cinco intentos.");
  }

  return hechos;
}

/* -------------------------------------------------------------------------- */
/*  Asignar                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Le pone dueño a un cartel, o se lo saca si `businessId` es null.
 *
 * `asignado_at` se pisa en cada cambio: sirve para leer los escaneos contra las
 * altas del comercio DESDE que tiene este cartel. Sin esa fecha, un cartel
 * reasignado arrastraría las altas del dueño anterior y el número no diría nada.
 *
 * Los escaneos NO se reinician a propósito: cuentan la vida de la pieza física,
 * que es lo que se quiere saber cuando uno se pregunta si ese acrílico, parado
 * en ese lugar del mostrador, sirve para algo.
 */
export async function asignarCartel(
  codigo: string,
  businessId: string | null,
): Promise<Cartel | null> {
  const filas = (await sql()`
    update carteles
       set business_id = ${businessId}::uuid,
           asignado_at = case when ${businessId}::uuid is null then null else now() end
     where codigo = ${codigo}
    returning *
  `) as Cartel[];
  return filas[0] ?? null;
}

/* -------------------------------------------------------------------------- */
/*  Leer                                                                       */
/* -------------------------------------------------------------------------- */

/** Todos los carteles, sin asignar primero, que son los que hay para repartir. */
export async function listarCarteles(): Promise<CartelConComercio[]> {
  return (await sql()`
    select c.*,
           b.slug,
           b.name as nombre,
           coalesce((
             select count(*)::int
               from customers cu
              where cu.business_id = b.id
                and (c.asignado_at is null or cu.created_at >= c.asignado_at)
           ), 0) as altas_desde
      from carteles c
      left join businesses b on b.id = c.business_id
     order by (c.business_id is not null), c.created_at desc
  `) as CartelConComercio[];
}

/** Los carteles de un comercio, para mostrarle sus escaneos en el panel. */
export async function cartelesDe(businessId: string): Promise<Cartel[]> {
  return (await sql()`
    select * from carteles where business_id = ${businessId} order by created_at
  `) as Cartel[];
}

/* -------------------------------------------------------------------------- */
/*  Resolver un escaneo                                                        */
/* -------------------------------------------------------------------------- */

export type Resolucion =
  | { estado: "no-existe" }
  | { estado: "sin-asignar"; codigo: string }
  | { estado: "listo"; codigo: string; comercio: Business };

/**
 * Qué hay detrás de un código, y anota el escaneo.
 *
 * El conteo va en la misma consulta que la lectura para que sea un solo viaje a
 * la base: esto corre con alguien parado en el mostrador esperando que se le
 * abra la página, y cada ida y vuelta a Neon se siente.
 *
 * `contar` viene en false para los robots. Un link compartido por WhatsApp hace
 * que el servidor de Meta abra la dirección para armar la vista previa, y eso
 * no es un cliente frente a un mostrador. Contarlo infla el número justo cuando
 * el comercio está mirando si su cartel sirve.
 */
export async function resolverCodigo(codigo: string, contar: boolean): Promise<Resolucion> {
  const filas = (await sql()`
    with tocado as (
      update carteles
         set escaneos = escaneos + case when ${contar} then 1 else 0 end,
             primer_escaneo_at = coalesce(primer_escaneo_at, case when ${contar} then now() end),
             ultimo_escaneo_at = case when ${contar} then now() else ultimo_escaneo_at end
       where codigo = ${codigo}
      returning business_id
    )
    select t.business_id, to_jsonb(b) as comercio
      from tocado t
      left join businesses b on b.id = t.business_id
  `) as Array<{ business_id: string | null; comercio: Business | null }>;

  const fila = filas[0];
  if (!fila) return { estado: "no-existe" };
  if (!fila.comercio) return { estado: "sin-asignar", codigo };
  return { estado: "listo", codigo, comercio: fila.comercio };
}

/**
 * ¿Esto es una persona o un robot armando una vista previa?
 *
 * Es una heurística y no pretende ser otra cosa. Errar hacia NO contar es lo
 * correcto: un escaneo de menos deja el número apenas conservador, uno de más
 * le hace creer al comercio que su cartel funciona cuando no lo vio nadie.
 */
export function pareceRobot(userAgent: string | null): boolean {
  if (!userAgent) return true; // sin agente, casi siempre es un script
  return /bot|crawler|spider|preview|facebookexternalhit|whatsapp|telegram|slackbot|discord|twitterbot|linkedin|embedly|curl|wget|headless|lighthouse|monitor|python-requests|axios|go-http/i.test(
    userAgent,
  );
}
