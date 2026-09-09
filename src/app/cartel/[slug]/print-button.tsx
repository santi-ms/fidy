"use client";

export type Formato = "a6" | "a5" | "a4";

const OPCIONES: Array<{ id: Formato; nombre: string; detalle: string }> = [
  { id: "a6", nombre: "15 × 10", detalle: "150 x 100 mm, para atril de mostrador" },
  { id: "a5", nombre: "A5", detalle: "para atril grande" },
  { id: "a4", nombre: "A4", detalle: "para la pared" },
];

export function PrintButton({ slug, formato }: { slug: string; formato: Formato }) {
  return (
    <div
      style={{
        display: "flex",
        gap: 10,
        justifyContent: "center",
        alignItems: "center",
        flexWrap: "wrap",
        marginBottom: 16,
      }}
    >
      <button type="button" className="btn" onClick={() => window.print()}>
        Imprimir
      </button>

      <div style={{ display: "flex", gap: 6 }}>
        {OPCIONES.map((o) => (
          <a
            key={o.id}
            className={o.id === formato ? "btn" : "btn btn-ghost"}
            href={`/cartel/${slug}${o.id === "a6" ? "" : `?size=${o.id}`}`}
            title={o.detalle}
            style={{ padding: "10px 14px", fontSize: 14 }}
          >
            {o.nombre}
          </a>
        ))}
      </div>

      {/* Los dos formatos del QR suelto, para quien arma su propio arte.
          El SVG es el que hay que usar en Canva o Illustrator: se agranda
          cuanto haga falta sin que se despeine un módulo. El PNG queda para
          los programas que no aceptan vectores. Los dos salen con la zona de
          silencio de cuatro módulos, que es lo que hace que el código se siga
          leyendo cuando se lo pega sobre un fondo oscuro. */}
      <a className="btn btn-ghost" href={`/api/qr/${slug}?formato=svg`} download>
        QR en SVG
      </a>
      <a className="btn btn-ghost" href={`/api/qr/${slug}?size=2400`} download>
        QR en PNG
      </a>
    </div>
  );
}
