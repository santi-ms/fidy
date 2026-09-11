"use client";

/**
 * La red de abajo de todo: falla el layout raíz.
 *
 * Sólo se ve cuando revienta algo tan arriba que ni error.tsx llega a
 * dibujarse. Reemplaza el documento entero, así que tiene que traer su propio
 * <html> y su propio <body>, y —esto es lo que se olvida siempre— el CSS del
 * layout NO se aplica acá: por eso los estilos van escritos a mano en el
 * atributo y no con las clases del sitio, que en esta pantalla no existen.
 *
 * Dos colores nada más, y los dos fijos: si estamos en este archivo, no hay
 * ninguna garantía de que las variables de tinta se hayan cargado.
 */

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="es-AR">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          background: "#faf9f7",
          color: "#14120f",
          fontFamily:
            "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
          padding: 24,
        }}
      >
        <div style={{ textAlign: "center", maxWidth: "40ch" }}>
          <h1 style={{ fontSize: 26, lineHeight: 1.15, margin: "0 0 12px" }}>
            Se nos cayó el sitio por un momento
          </h1>
          <p style={{ margin: "0 0 24px", color: "#5b554c" }}>
            Estamos al tanto. Probá de nuevo en un minuto.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              font: "inherit",
              fontWeight: 600,
              padding: "10px 18px",
              borderRadius: 10,
              border: "1px solid #14120f",
              background: "#14120f",
              color: "#faf9f7",
              cursor: "pointer",
            }}
          >
            Probar de nuevo
          </button>
          {error.digest && (
            <p style={{ marginTop: 22, fontSize: 12, color: "#8a8278" }}>
              Referencia: {error.digest}
            </p>
          )}
        </div>
      </body>
    </html>
  );
}
