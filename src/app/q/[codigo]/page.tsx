/**
 * Lo que hay detrás del QR impreso.
 *
 *   /q/K7M3PQ  →  /alta/{slug} del comercio al que esté asignado ese cartel
 *
 * Es la única página del sitio que existe para no verse: el cliente escanea el
 * acrílico del mostrador, o apoya el teléfono en el sticker NFC pegado atrás, y
 * tiene que estar en el formulario antes de darse cuenta de que pasó por acá.
 *
 * NO SE PUEDE CACHEAR, y por eso `force-dynamic` y el redirect temporal. Todo
 * el punto de esta ruta es que el destino se pueda cambiar después de imprimir.
 * Un 301, o una respuesta que se quede guardada en el navegador o en el borde,
 * congelaría el destino en el aparato de cada cliente y convertiría el código
 * en lo mismo que estamos evitando: algo que se define en la imprenta.
 */

import { redirect, notFound } from "next/navigation";
import { headers } from "next/headers";
import Link from "next/link";
import { normalizarCodigo, resolverCodigo, pareceRobot } from "@/lib/carteles";
import { publicEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

export const metadata = {
  title: `Sumate · ${publicEnv.brandName}`,
  // Que no lo indexe nadie: es una redirección, no una página.
  robots: { index: false, follow: false },
};

export default async function CodigoPage({
  params,
}: {
  params: Promise<{ codigo: string }>;
}) {
  const { codigo: bruto } = await params;

  const codigo = normalizarCodigo(bruto);
  if (!codigo) notFound();

  const cabeceras = await headers();
  const contar = !pareceRobot(cabeceras.get("user-agent"));

  const r = await resolverCodigo(codigo, contar);

  if (r.estado === "no-existe") notFound();

  if (r.estado === "listo") {
    // `redirect` lanza: nada de lo que sigue corre en este caso.
    redirect(`/alta/${r.comercio.slug}`);
  }

  /*
   * El código existe pero todavía no tiene comercio.
   *
   * Pasa en el hueco entre imprimir la tanda y venderla, y también cuando un
   * local cierra y el acrílico vuelve. Quien llega acá es casi siempre Santi
   * probando un cartel recién impreso, pero puede ser un cliente si alguien
   * dejó el acrílico parado antes de tiempo. Por eso el texto no le habla al
   * cliente de un error: le dice que todavía no está listo, sin hacerlo sentir
   * que rompió algo.
   */
  return (
    <main className="container narrow" style={{ paddingTop: 60, paddingBottom: 80 }}>
      <div style={{ textAlign: "center", maxWidth: "44ch", margin: "0 auto" }}>
        <p
          className="mono"
          style={{
            fontSize: 13,
            letterSpacing: ".12em",
            color: "var(--ink-2)",
            marginBottom: 18,
          }}
        >
          CARTEL {codigo}
        </p>
        <h1 style={{ fontSize: 28, lineHeight: 1.15, margin: "0 0 14px" }}>
          Este cartel todavía no está en uso
        </h1>
        <p style={{ color: "var(--ink-2)", margin: "0 0 26px" }}>
          El código funciona, pero todavía no está asignado a ningún local. Si lo
          viste en un mostrador, avisale a quien atiende: se activa en un minuto.
        </p>
        <Link className="btn" href="/">
          Ver qué es {publicEnv.brandName}
        </Link>
      </div>
    </main>
  );
}
