/**
 * La vuelta de Mercado Pago.
 *
 * Esta pantalla NO confirma nada, y esa es toda su razón de ser. El dueño
 * llega acá porque apretó un botón en el checkout, no porque el cobro haya
 * salido: la aprobación de la tarjeta puede tardar, puede rebotar, y el aviso
 * llega por el webhook varios segundos después.
 *
 * Escribir "¡Listo, ya está pago!" acá sería mentir en el 3% de los casos, que
 * es exactamente el 3% que después reclama. Así que dice lo único que es
 * cierto —"lo estamos confirmando"— y muestra el estado de verdad si ya llegó.
 */

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { sql } from "@/lib/db";
import { brand, waBase } from "@/lib/brand";
import { hayMercadoPago } from "@/lib/mercadopago";
import { Nav, Footer } from "@/components/chrome";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Gracias · ${brand.name}`,
  robots: { index: false, follow: false },
};

export default async function GraciasPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  if (!hayMercadoPago()) notFound();

  const { token } = await params;

  const filas = (await sql()`
    select name, mp_status from businesses where panel_token = ${token} limit 1
  `) as Array<{ name: string; mp_status: string | null }>;

  const local = filas[0];
  if (!local) notFound();

  const confirmado = local.mp_status === "authorized";

  return (
    <>
      <Nav />
      <main className="container" style={{ maxWidth: 560, padding: "56px 20px 80px" }}>
        <p className="volanta">{local.name}</p>
        <h1
          style={{
            fontSize: "clamp(28px, 5.6vw, 38px)",
            lineHeight: 1.12,
            letterSpacing: "-0.03em",
            margin: "0 0 14px",
            textWrap: "balance",
          }}
        >
          {confirmado ? "Listo, tu local quedó activo" : "Gracias. Estamos confirmando el pago"}
        </h1>

        <p style={{ color: "var(--ink-2)", fontSize: 17, margin: "0 0 24px", maxWidth: "46ch" }}>
          {confirmado
            ? "Ya no tenés tope de clientes. Podés seguir usando todo igual que antes: no cambia nada de lo que ya tenías armado."
            : "Mercado Pago nos avisa apenas termina de procesar tu tarjeta. Suele tardar unos segundos, a veces unos minutos. No hace falta que hagas nada ni que pagues de nuevo."}
        </p>

        <div className="stack" style={{ gap: 12, alignItems: "flex-start" }}>
          <a className="btn-ember" href={`/panel/${token}`}>
            Volver a mi panel
          </a>
          {!confirmado && (
            <a className="link-texto" href={`/pago/${token}`}>
              Ver el estado del pago
            </a>
          )}
        </div>

        <p style={{ color: "var(--ink-3)", fontSize: 14, marginTop: 32 }}>
          Si en diez minutos seguís viendo esto,{" "}
          <a href={`${waBase()}${encodeURIComponent(`Hola! Pagué Fidy para ${local.name} y no me figura.`)}`}>
            escribinos por WhatsApp
          </a>{" "}
          con el comprobante de Mercado Pago y lo resolvemos hoy.
        </p>
      </main>
      <Footer />
    </>
  );
}
