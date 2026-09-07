/**
 * La pantalla de pago del comercio.
 *
 *   /pago/{panel_token}
 *
 * Es el link que Santi manda por WhatsApp después de dejarle el local andando.
 * Ese es el momento exacto en que se cobra: el dueño ya vio su cartel impreso,
 * ya se hizo una tarjeta de prueba y ya entendió qué compró. Mandar el link de
 * pago antes de eso es pedirle plata a alguien que todavía no vio nada.
 *
 * El token del panel alcanza como llave: lo peor que puede hacer un tercero que
 * lo tenga es pagarle la cuota a otro.
 */

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { sql } from "@/lib/db";
import { brand, waBase } from "@/lib/brand";
import { hayMercadoPago } from "@/lib/mercadopago";
import { planes } from "@/lib/plans";
import { Nav, Footer } from "@/components/chrome";
import { PagoForm } from "./pago-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Activá tu local · ${brand.name}`,
  robots: { index: false, follow: false },
};

const FECHA = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "America/Argentina/Buenos_Aires",
});

interface Fila {
  name: string;
  plan: string;
  mp_status: string | null;
  paid_until: string | null;
  clientes: number;
}

export default async function PagoPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  if (!hayMercadoPago()) notFound();

  const { token } = await params;

  const filas = (await sql()`
    select b.name, b.plan, b.mp_status, b.paid_until,
           (select count(*)::int
              from cards c join programs p on p.id = c.program_id
             where p.business_id = b.id and c.status = 'active') as clientes
      from businesses b
     where b.panel_token = ${token}
     limit 1
  `) as Fila[];

  const local = filas[0];
  if (!local) notFound();

  const alDia = local.mp_status === "authorized";
  const pagos = planes().filter((p) => p.id !== "free");

  return (
    <>
      <Nav />
      <main className="container" style={{ maxWidth: 560, padding: "40px 20px 72px" }}>
        <p className="volanta">{local.name}</p>
        <h1
          style={{
            fontSize: "clamp(28px, 5.6vw, 38px)",
            lineHeight: 1.12,
            letterSpacing: "-0.03em",
            margin: "0 0 12px",
            textWrap: "balance",
          }}
        >
          {alDia ? "Tu local ya está al día" : "Activá tu local sin límite de clientes"}
        </h1>

        {alDia ? (
          <>
            <p style={{ color: "var(--ink-2)", fontSize: 17, margin: "0 0 24px" }}>
              El pago está activo.
              {local.paid_until
                ? ` La próxima cuota se cobra el ${FECHA.format(new Date(local.paid_until))}.`
                : ""}
            </p>
            <p style={{ color: "var(--ink-2)" }}>
              Si querés cambiar de plan o dar de baja,{" "}
              <a href={`${waBase()}${encodeURIComponent(`Hola! Quiero cambiar el plan de ${local.name}.`)}`}>
                escribinos por WhatsApp
              </a>
              . Sin permanencia y sin vueltas.
            </p>
          </>
        ) : (
          <>
            <p style={{ color: "var(--ink-2)", fontSize: 17, margin: "0 0 8px", maxWidth: "46ch" }}>
              {local.plan === "free"
                ? `Hoy estás en el plan gratis, que llega hasta 10 clientes con tarjeta. Ya tenés ${local.clientes}.`
                : "Elegí cómo querés pagarlo. Podés dar de baja cuando quieras."}
            </p>

            {/* Lo que se lleva por pagar, en tres renglones. Sin esto la
                pantalla es un formulario de cobro; con esto es una decisión. */}
            <ul className="pago-incluye">
              <li>Clientes y tarjetas sin límite</li>
              <li>Te imprimimos el cartel y te lo mandamos al local</li>
              <li>Soporte por WhatsApp, te contestamos el mismo día</li>
            </ul>

            <PagoForm token={token} planes={pagos} waBase={waBase()} />
          </>
        )}
      </main>
      <Footer />
    </>
  );
}
