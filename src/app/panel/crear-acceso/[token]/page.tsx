/**
 * Crear el acceso, la primera vez.
 *
 * A esta pantalla se llega con el link de siempre, el que lleva el token. Es la
 * rampa para los comercios que ya estaban andando cuando el panel pasó a pedir
 * contraseña: el link que tienen guardado en WhatsApp los trae acá en vez de
 * dejarlos afuera.
 *
 * Una sola vez. Desde que el comercio elige su contraseña, el mismo link deja
 * de abrir nada y manda a entrar, así que quien lo tenga reenviado se queda
 * con una dirección y sin llave.
 */

import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { sql } from "@/lib/db";
import type { Business } from "@/lib/db";
import { brand } from "@/lib/brand";
import { hayMail } from "@/lib/mail";
import { Nav, Footer } from "@/components/chrome";
import { CrearAccesoForm } from "./crear-acceso-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Creá tu acceso · ${brand.name}`,
  robots: { index: false, follow: false },
};

export default async function CrearAccesoPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  const filas = (await sql()`
    select * from businesses where panel_token = ${token} limit 1
  `) as Business[];
  const comercio = filas[0];
  if (!comercio) notFound();

  // Ya lo creó: acá no hay nada que hacer, y dejar la pantalla abierta sería
  // ofrecer cambiar la contraseña a cualquiera que tenga el link viejo.
  if (comercio.password_hash) {
    redirect(`/panel/entrar?volver=${encodeURIComponent(`/panel/${token}`)}`);
  }

  return (
    <>
      <Nav />
      <main className="container" style={{ maxWidth: 460, padding: "40px 20px 72px" }}>
        <p className="volanta">{comercio.name}</p>
        <h1
          style={{
            fontSize: "clamp(26px, 5vw, 34px)",
            lineHeight: 1.15,
            letterSpacing: "-0.02em",
            margin: "0 0 12px",
            textWrap: "balance",
          }}
        >
          Creá tu acceso al panel
        </h1>
        <p style={{ color: "var(--ink-2)", fontSize: 16, margin: "0 0 12px", maxWidth: "40ch" }}>
          Elegís un mail y una contraseña, y desde ahora el panel se abre con
          eso. El link solo ya no alcanza: quien lo tenga reenviado no entra ni
          se baja los teléfonos de tus clientes.
        </p>
        {/* Este paso lo hace una sola persona y queda hecho. Si el link llegó
            reenviado —al grupo del local, a un empleado— y esa persona sigue,
            se queda con el panel y el dueño afuera. Decirlo acá es más barato
            que destrabarlo después. */}
        <p style={{ color: "var(--ink-2)", fontSize: 15, margin: "0 0 28px", maxWidth: "40ch" }}>
          <b>Este paso es para quien maneja el local.</b> Si te llegó
          reenviado, no sigas: avisale al dueño que le llegó a vos.
        </p>

        {/* Si el envío de mails está apagado, el formulario no puede prometer
            un link de recuperación: hoy la única salida es escribir por
            WhatsApp. Lo sabe el servidor, así que se lo pasamos. */}
        <CrearAccesoForm token={token} porMail={hayMail()} />
      </main>
      <Footer />
    </>
  );
}
