/**
 * Los planes.
 *
 * Este archivo es la única fuente de verdad: lo lee la portada para dibujar el
 * precio y lo lee el alta para dejar entrar o no a un cliente nuevo. Si el tope
 * viviera en dos lados, tarde o temprano la página prometería diez clientes y
 * el sistema cortaría en otro número, que es la clase de error que se descubre
 * con un comercio enojado del otro lado del teléfono.
 *
 * Por qué el plan gratis es viable: un comercio en `free` no cuesta
 * prácticamente nada. Google y Apple no cobran por emitir ni por notificar,
 * diez tarjetas no mueven la aguja en la base, y lo único caro —la cuenta de
 * Apple Developer— es un costo fijo anual que ya está pago. Lo que sí cuesta es
 * el soporte humano, y por eso el plan gratis no lo incluye.
 *
 * Y por qué diez y no cien: diez clientes los junta una cafetería en dos días.
 * Alcanza de sobra para ver el circuito completo andando con gente de verdad —
 * que es lo que decide la compra— y no alcanza para usarlo como programa de
 * fidelidad. Un plan gratis que sirve para trabajar no se convierte nunca.
 */

import { priceMonthly, priceYearly, pesos } from "./brand";

export type PlanId = "free" | "mensual" | "anual";

export interface Plan {
  id: PlanId;
  nombre: string;
  /** Tope de tarjetas activas. null = sin tope. */
  tope: number | null;
  /** Qué se cobra por mes. 0 en el plan gratis. */
  porMes: number;
  /** Qué se paga de una, si el plan es anual. */
  deUnaVez?: number;
  gancho: string;
  incluye: string[];
  noIncluye: string[];
  cta: string;
}

/** El tope del plan gratis, en tarjetas activas. */
export const TOPE_FREE = 10;

const COMUN = [
  "Los seis tipos de programa, y los cambiás cuando quieras",
  "Tarjeta en Google Wallet y en Apple Wallet",
  "Avisos al celular de tus clientes, sin pagar por mensaje",
  "Las campañas automáticas",
  "El panel con tus datos, exportables cuando quieras",
];

export function planes(): Plan[] {
  const mes = priceMonthly();
  const anual = priceYearly();

  return [
    {
      id: "free",
      nombre: "Probalo gratis",
      tope: TOPE_FREE,
      porMes: 0,
      gancho: `Hasta ${TOPE_FREE} clientes con tarjeta. Sin tarjeta de crédito y sin vencimiento.`,
      incluye: [
        `Hasta ${TOPE_FREE} clientes con tarjeta`,
        ...COMUN,
        "El cartel del mostrador, para que lo imprimas vos",
      ],
      noIncluye: [
        "El cartel impreso y enviado a tu local",
        "Soporte por WhatsApp con respuesta el mismo día",
      ],
      cta: "Empezar gratis",
    },
    {
      id: "mensual",
      nombre: "Mensual",
      tope: null,
      porMes: mes,
      gancho: "Clientes y tarjetas sin límite. Mes a mes, sin permanencia.",
      incluye: [
        "El alta la hacemos nosotros",
        "Todos tus clientes y todas tus tarjetas, sin límite",
        ...COMUN,
        "El cartel del mostrador, diseñado e impreso",
        "Soporte por WhatsApp, te contesta una persona",
      ],
      noIncluye: [],
      cta: "Quiero arrancar",
    },
    {
      id: "anual",
      nombre: "Anual",
      tope: null,
      porMes: anual,
      deUnaVez: anual * 12,
      gancho: `Lo mismo que el mensual, pagando el año. Te ahorrás ${pesos((mes - anual) * 12)}.`,
      incluye: [
        "Todo lo del plan mensual",
        "Dos meses de regalo",
        "El precio te queda congelado los doce meses",
      ],
      noIncluye: [],
      cta: "Quiero el anual",
    },
  ];
}

export function plan(id: PlanId): Plan {
  return planes().find((p) => p.id === id) ?? planes()[0];
}

/** El tope de tarjetas de un comercio, según su plan. null = sin tope. */
export function topeDe(planId: string | null | undefined): number | null {
  return planId === "mensual" || planId === "anual" ? null : TOPE_FREE;
}
