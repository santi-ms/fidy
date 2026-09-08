/**
 * Mandar mails. Hoy sólo uno: el de recuperar la contraseña del panel.
 *
 * Va por Resend porque el plan gratuito son 3.000 mails por mes y 100 por día,
 * que para avisarle a un puñado de comercios que se olvidaron la clave sobra
 * por años. La API es un POST con JSON: no hace falta SDK ni dependencia.
 *
 * Apagado por defecto, igual que Mercado Pago. Sin `RESEND_API_KEY` el sitio
 * funciona entero y la pantalla de recuperación, en vez de mentir con un "te
 * mandamos un mail" que no salió, manda a escribir por WhatsApp. Un comercio
 * esperando un mail que nunca llega es peor que uno al que le dijeron la
 * verdad de entrada.
 *
 * Para prenderlo: verificar fidy.com.ar en resend.com/domains, sacar la clave
 * y cargar `RESEND_API_KEY` en Vercel.
 */

const API = "https://api.resend.com/emails";

/** ¿Se pueden mandar mails? */
export function hayMail(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

/** Desde qué dirección salen. Tiene que ser de un dominio verificado en Resend. */
function remitente(): string {
  return process.env.MAIL_REMITENTE?.trim() || "Fidy <hola@fidy.com.ar>";
}

export interface Mail {
  para: string;
  asunto: string;
  /** Cuerpo en texto plano. Se convierte a HTML simple para los que lo piden. */
  texto: string;
}

/**
 * Manda un mail. Devuelve si salió.
 *
 * No tira excepción a propósito: el que llama siempre tiene algo mejor que
 * hacer que romper —mostrar el link en pantalla, mandar a WhatsApp—, y una
 * caída del proveedor de mails no tiene por qué tumbar una pantalla.
 */
export async function mandarMail(m: Mail): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;

  try {
    const res = await fetch(API, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: remitente(),
        to: [m.para],
        subject: m.asunto,
        text: m.texto,
        html: aHtml(m.texto),
      }),
    });

    if (!res.ok) {
      const detalle = await res.text().catch(() => "");
      console.error(`[mail] ${res.status} al mandar a ${tapado(m.para)}: ${detalle.slice(0, 300)}`);
      return false;
    }
    return true;
  } catch (err) {
    console.error(`[mail] no se pudo mandar a ${tapado(m.para)}:`, (err as Error).message);
    return false;
  }
}

/**
 * El mail, tapado, para el log.
 *
 * Los logs de Vercel los puede mirar cualquiera del equipo y quedan guardados;
 * la dirección completa de un cliente no tiene por qué estar ahí.
 */
function tapado(mail: string): string {
  const [antes, dominio] = mail.split("@");
  if (!dominio) return "***";
  return `${antes.slice(0, 2)}***@${dominio}`;
}

/** Texto plano a HTML mínimo: párrafos y links. Sin plantilla ni imágenes. */
function aHtml(texto: string): string {
  const escapado = texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  const conLinks = escapado.replace(
    /(https?:\/\/[^\s<]+)/g,
    '<a href="$1" style="color:#5B3DF5">$1</a>',
  );

  const parrafos = conLinks
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 16px">${p.replace(/\n/g, "<br>")}</p>`)
    .join("");

  return (
    `<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;` +
    `font-size:15px;line-height:1.6;color:#1a1a1a;max-width:520px">${parrafos}</div>`
  );
}
