/**
 * Los seis sellos.
 *
 * Archivo aparte y sin una sola dependencia, y ese es todo el punto: el
 * selector del panel es un componente de cliente y necesita estos trazos, pero
 * `stamp-image.ts` importa sharp, que es un módulo nativo de Node. Importando
 * de ahí, el navegador se bajaba sharp entero para dibujar seis dibujitos —y
 * el build se caía, que fue la única razón por la que nos enteramos.
 *
 * Los trazos viven acá y `stamp-image.ts` los importa, así que el sello que
 * elige el comercio es literalmente el mismo que se imprime en su tarjeta.
 */

export type StampIcon = "circle" | "coffee" | "star" | "heart" | "check" | "paw";

/** En una caja de 24x24. */
export const ICON_PATHS: Record<Exclude<StampIcon, "circle">, string> = {
  coffee:
    "M5 8h11v5.5a4.5 4.5 0 0 1-4.5 4.5h-2A4.5 4.5 0 0 1 5 13.5V8Zm11 1.5h1.75a2.25 2.25 0 0 1 0 4.5H16v-4.5ZM6 20h10v1.4H6V20Z",
  star: "M12 3.6l2.6 5.6 6 .8-4.4 4.2 1.1 6.1-5.3-3-5.3 3 1.1-6.1L3.4 10l6-.8L12 3.6Z",
  heart:
    "M12 20.4l-1.3-1.2C6.1 15.1 3.2 12.5 3.2 9.3A4.6 4.6 0 0 1 7.8 4.7c1.5 0 3 .7 4.2 2 1.2-1.3 2.7-2 4.2-2a4.6 4.6 0 0 1 4.6 4.6c0 3.2-2.9 5.8-7.5 9.9L12 20.4Z",
  check: "M9.6 16.7L5 12.1l1.6-1.6 3 3 7.8-7.8L19 7.3l-9.4 9.4Z",
  paw: "M7 11.5a2.2 2.2 0 1 1 0-4.4 2.2 2.2 0 0 1 0 4.4Zm10 0a2.2 2.2 0 1 1 0-4.4 2.2 2.2 0 0 1 0 4.4ZM9.8 7.3a2 2 0 1 1 0-4 2 2 0 0 1 0 4Zm4.4 0a2 2 0 1 1 0-4 2 2 0 0 1 0 4ZM12 12.4c2.6 0 4.7 1.9 4.7 4.2 0 1.6-1.2 2.6-2.8 2.6-.8 0-1.3-.3-1.9-.3s-1.1.3-1.9.3c-1.6 0-2.8-1-2.8-2.6 0-2.3 2.1-4.2 4.7-4.2Z",
};
