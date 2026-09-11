/**
 * "Listo, tu local ya está andando."
 *
 * Es la pantalla más importante del alta autoservicio y la que más fácil se
 * arruina. El dueño acaba de crear su programa y todavía no hizo nada con él:
 * si se va de acá sin imprimir el cartel, el programa se muere sin que nadie
 * se entere, y el alta no sirvió para nada.
 *
 * Por eso no es una felicitación con tres links. Es una lista de tres cosas
 * para hacer, en el orden en que hay que hacerlas, y la primera —imprimir el
 * cartel— es la única que importa de verdad.
 *
 * El token del panel viaja en la URL, pero YA NO ES LA LLAVE: desde que el
 * panel pide contraseña, el link lleva a elegir mail y clave la primera vez, y
 * después a entrar. Lo que sí sigue siendo cierto es que el primero que abre
 * ese link se queda con el panel, así que la página se lo dice de frente y le
 * pide que no lo reenvíe. Se dibuja sin caché porque muestra el PIN.
 */

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { sql } from "@/lib/db";
import { brand, waBase } from "@/lib/brand";
import { autoservicioActivo } from "@/lib/env";
import { TOPE_FREE } from "@/lib/plans";
import { Nav, Footer } from "@/components/chrome";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Tu local ya está andando · ${brand.name}`,
  // Es una pantalla privada: no tiene por qué estar en ningún buscador.
  robots: { index: false, follow: false },
};

interface Fila {
  name: string;
  slug: string;
  program_name: string;
  pin: string | null;
}

export default async function ListoPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  if (!autoservicioActivo()) notFound();

  const { token } = await params;

  const filas = (await sql()`
    select b.name, b.slug, p.name as program_name, s.pin
      from businesses b
      join programs p on p.business_id = b.id and p.active
      left join staff s on s.business_id = b.id and s.active
     where b.panel_token = ${token}
     limit 1
  `) as Fila[];

  const local = filas[0];
  if (!local) notFound();

  const sitio = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://fidy.com.ar").replace(/\/$/, "");

  const mensajeEmpleado = encodeURIComponent(
    `Hola! Para cargar las tarjetas de ${local.name} entrá acá: ${sitio}/scan\n` +
      `Tu PIN es ${local.pin ?? "el que te di"}.`
  );

  return (
    <>
      <Nav />
      <main className="container" style={{ maxWidth: 640, padding: "40px 20px 72px" }}>
        <p className="volanta">Listo</p>
        <h1
          style={{
            fontSize: "clamp(28px, 5.6vw, 38px)",
            lineHeight: 1.12,
            letterSpacing: "-0.03em",
            margin: "0 0 10px",
            textWrap: "balance",
          }}
        >
          {local.name} ya tiene su programa
        </h1>
        <p style={{ color: "var(--ink-2)", fontSize: 17, margin: "0 0 8px" }}>
          «{local.program_name}», gratis hasta {TOPE_FREE} clientes con tarjeta.
        </p>

        {/* El aviso va arriba de todo y no en la letra chica del pie. El link
            del panel es de un solo uso hasta que el dueño elige contraseña: el
            primero que lo abre se queda con el panel. Y sin guardarlo, no hay
            forma de volver salvo escribir por WhatsApp. */}
        <div
          className="card"
          style={{ padding: 16, margin: "24px 0 32px", borderColor: "var(--stamp)" }}
        >
          <b>Guardá esta página en favoritos y no la reenvíes.</b>{" "}
          <span style={{ color: "var(--ink-2)" }}>
            Con el botón de abajo entrás por primera vez a tu panel y elegís un
            mail y una contraseña. Es tu acceso personal: a tu equipo pasale sólo
            el escáner y el PIN del paso 3.
          </span>
        </div>

        <ol className="listo-pasos">
          <li>
            <h2>Imprimí el cartel y ponelo al lado de la caja</h2>
            <p>
              Es lo único que hace que tus clientes se enteren. Sin el cartel en
              el mostrador, no se suma nadie.
            </p>
            <a className="btn-ember" href={`/cartel/${local.slug}`} target="_blank" rel="noopener">
              Ver el cartel para imprimir
            </a>
          </li>

          <li>
            <h2>Probá vos mismo la tarjeta</h2>
            <p>
              Hacete una como si fueras un cliente. Así ves exactamente lo que
              va a ver la gente en el celular.
            </p>
            <a className="link-texto" href={`/alta/${local.slug}`} target="_blank" rel="noopener">
              {sitio.replace(/^https?:\/\//, "")}/alta/{local.slug}
            </a>
          </li>

          <li>
            <h2>Pasale el escáner a quien atiende</h2>
            <p>
              Con esto se cargan las ventas desde cualquier celular, sin instalar
              nada. El PIN sirve para saber quién registró cada una.
            </p>
            <p className="listo-pin">
              PIN del mostrador: <b>{local.pin ?? "—"}</b>
            </p>
            <a
              className="link-texto"
              href={`https://wa.me/?text=${mensajeEmpleado}`}
              target="_blank"
              rel="noopener"
            >
              Mandárselo por WhatsApp
            </a>
          </li>
        </ol>

        <div className="card" style={{ padding: 20, marginTop: 32 }}>
          <h2 style={{ fontSize: 18, margin: "0 0 8px" }}>Tu panel</h2>
          <p style={{ color: "var(--ink-2)", margin: "0 0 14px" }}>
            Acá mirás cuántos clientes tenés, quién hace rato que no viene y
            quién cargó cada venta. También bajás la planilla con tus clientes
            cuando quieras: los datos son tuyos.
          </p>
          <a className="btn" href={`/panel/${token}`}>
            Crear mi acceso y abrir el panel
          </a>
        </div>

        <p style={{ color: "var(--ink-3)", fontSize: 14, marginTop: 28 }}>
          ¿Algo no salió como esperabas?{" "}
          <a href={`${waBase()}${encodeURIComponent(`Hola! Acabo de cargar ${local.name} en Fidy.`)}`}>
            Escribinos por WhatsApp
          </a>
          , te contestamos hoy.
        </p>
      </main>
      <Footer />
    </>
  );
}
