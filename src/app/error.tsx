"use client";

/**
 * Lo que se ve cuando algo revienta del lado del servidor.
 *
 * Hasta hoy no había nada: cualquier falla en una página —la base que tarda en
 * despertarse, una consulta contra una columna que todavía no se aplicó, la
 * conexión que se corta— terminaba en la pantalla por defecto de Next, blanca y
 * en inglés, diciendo "Application error: a server-side exception has occurred".
 *
 * Eso sale JUSTO donde más caro sale: /q/{codigo} y /alta/{slug} son páginas
 * dinámicas a propósito —el destino del cartel se tiene que poder cambiar
 * después de imprimirlo— así que no hay copia guardada que las salve. Si la
 * base no contesta, el cliente que apoyó el teléfono en el acrílico ve el error
 * crudo, con el dueño del local al lado.
 *
 * El botón dice "Probar de nuevo" y llama a reset(), que vuelve a renderizar el
 * mismo tramo sin recargar toda la página. En la falla más común —una consulta
 * que se cayó sola— con eso alcanza.
 */

import Link from "next/link";
import { useEffect } from "react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Que quede en los logs de Vercel con algo buscable adelante. El `digest`
    // es lo único que liga esta pantalla con el stack real del servidor.
    console.error("[fidy] falló una página:", error.digest ?? "", error.message);
  }, [error]);

  return (
    <main className="container narrow" style={{ paddingTop: 60, paddingBottom: 80 }}>
      <div style={{ textAlign: "center", maxWidth: "44ch", margin: "0 auto" }}>
        <h1 style={{ fontSize: 28, lineHeight: 1.15, margin: "0 0 14px" }}>
          Se nos cortó algo por un momento
        </h1>
        <p style={{ color: "var(--ink-2)", margin: "0 0 26px" }}>
          No es culpa tuya y no perdiste nada. Probá de nuevo: casi siempre
          entra a la segunda.
        </p>
        <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          <button type="button" className="btn btn-accent" onClick={reset}>
            Probar de nuevo
          </button>
          <Link className="btn btn-ghost" href="/">
            Ir al inicio
          </Link>
        </div>
      </div>
    </main>
  );
}
