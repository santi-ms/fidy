/**
 * Las cifras que muestra la portada.
 *
 * Antes salían de tres `select count(*)` contra la base en cada visita. Ahora
 * son constantes, y se editan acá abajo.
 *
 * El cambio tiene una ventaja concreta: la portada es la página más visitada
 * del sitio y era la única que le pegaba tres veces a Postgres para dibujar
 * tres números que se mueven una vez por semana. Ahora no le pega ninguna.
 *
 * Y una desventaja, que es la razón de este comentario: dejaron de
 * actualizarse solas. Si nadie las toca, dentro de seis meses la portada va a
 * seguir diciendo lo mismo. Por eso están en un solo lugar, arriba de todo y
 * con nombre claro.
 *
 * Para ver los valores que hay en la base en cualquier momento:
 *
 *     npx tsx --env-file=.env.local scripts/cifras.ts
 */

/* -------------------------------------------------------------------------- */
/*  Las cifras · editar acá                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Comercios con el programa andando.
 *
 * La cuenta que reemplaza esta constante excluía los comercios de
 * demostración: `cafe-rivadavia` y `demo-fidy`, más los `fidy-demo-*`. Son
 * inventados —uno para que las capturas muestren volumen, otro para que un
 * visitante pruebe la tarjeta sin registrarse, y los cinco últimos para
 * ejercitar los tipos de programa—, así que nunca contaron como clientes.
 */
export const COMERCIOS = 15;

/** Tarjetas activas en billeteras de clientes finales. */
export const TARJETAS = 300;

/** Sellos y puntos cargados en los últimos 30 días. */
export const SELLOS_30_DIAS = 900;

/** Cuándo se actualizaron estos tres números por última vez. */
export const ACTUALIZADO = "2026-09-06";

/* -------------------------------------------------------------------------- */

export interface CifrasPortada {
  comercios: number;
  tarjetas: number;
  sellos30: number;
  /**
   * Si todavía somos pocos. Con tres comercios o menos la banda cambia de
   * forma sola: en vez de tres cajas grandes con números chicos adentro,
   * escribe una frase con la fecha de arranque, que es como se dice un número
   * chico sin que parezca que se lo quiso esconder.
   */
  arranque: boolean;
}

export function cifrasPortada(): CifrasPortada {
  return {
    comercios: COMERCIOS,
    tarjetas: TARJETAS,
    sellos30: SELLOS_30_DIAS,
    arranque: COMERCIOS <= 3,
  };
}
