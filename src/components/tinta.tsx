/**
 * La tinta imperfecta.
 *
 * Un sello de goma nunca imprime parejo: el borde queda comido en dos o tres
 * puntos y la impresión sale torcida. Ese defecto es la firma visual de Fidy,
 * y está acá subido a sistema en tres escalas: los sellos, los filetes que
 * separan secciones, y el borde de las dos bandas de tinta.
 *
 * Por qué esto y no un degradado de moda: un modelo devuelve la mediana de su
 * corpus — bandas rectas, halos violeta, esquinas de 16px. Un borde irregular
 * derivado del propio logo no está en ninguna mediana, no carga una sola
 * imagen, y es literalmente cierto, porque Fidy reemplaza un sello de goma.
 *
 * REGLA: si el navegador no aplica los filtros, los sellos salen redondos y
 * los filetes rectos, y la página se ve bien igual. Una identidad que depende
 * de un filtro SVG es una identidad frágil.
 */

/** Un solo <defs> para toda la página: unos 700 bytes. Va una vez, en el layout. */
export function FiltrosDeTinta() {
  return (
    <svg width="0" height="0" aria-hidden="true" focusable="false" className="defs-tinta">
      <defs>
        {/* Cinco semillas: ningún sello ni ningún filete tiene la misma
            mordida que otro. Frecuencia baja y desplazamiento alto, porque con
            frecuencia alta queda pelusa, que se lee como un error de
            renderizado y no como tinta. */}
        {[1, 2, 3, 4, 5].map((n) => (
          <filter key={n} id={`tinta-${n}`} x="-15%" y="-15%" width="130%" height="130%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.055"
              numOctaves="2"
              seed={n}
              result="r"
            />
            <feDisplacementMap in="SourceGraphic" in2="r" scale="3" />
          </filter>
        ))}

        {/* El de los sellos muerde más, porque son círculos chicos. */}
        <filter id="tinta-sello" x="-25%" y="-25%" width="150%" height="150%">
          <feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="2" seed="7" result="r" />
          <feDisplacementMap in="SourceGraphic" in2="r" scale="2.2" />
        </filter>
      </defs>
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/*  Filete                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * La hairline que separa. No hay un solo `border: 1px` parejo en la portada:
 * cada división es un trazo que se adelgaza y se corta en dos o tres lugares,
 * como el borde de un sello al que se le está acabando la tinta.
 */
export function Filete({
  seed = 1,
  vertical = false,
  className,
}: {
  seed?: 1 | 2 | 3 | 4 | 5;
  vertical?: boolean;
  className?: string;
}) {
  if (vertical) {
    return (
      <svg
        className={`filete filete-v ${className ?? ""}`}
        viewBox="0 0 3 120"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M1.5 0 V120"
          stroke="currentColor"
          strokeWidth="1.5"
          filter={`url(#tinta-${seed})`}
        />
      </svg>
    );
  }

  return (
    <svg
      className={`filete ${className ?? ""}`}
      viewBox="0 0 1200 3"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M0 1.5 H1200"
        stroke="currentColor"
        strokeWidth="1.5"
        filter={`url(#tinta-${seed})`}
      />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/*  Mordida de banda                                                           */
/* -------------------------------------------------------------------------- */

/**
 * El borde superior de una banda de tinta, mordido a ancho completo.
 *
 * Exactamente DOS usos en toda la página, el segundo espejado: es una regla
 * del sistema — la tinta toca el papel dos veces — y no un recurso que se
 * repite hasta volverse plantilla.
 */
export function MordidaDeBanda({
  color,
  espejada = false,
}: {
  /** El color de la banda que empieza abajo. */
  color: string;
  espejada?: boolean;
}) {
  return (
    <svg
      className="mordida"
      viewBox="0 0 1200 24"
      preserveAspectRatio="none"
      aria-hidden="true"
      style={espejada ? { transform: "scaleX(-1)" } : undefined}
    >
      <path
        d="M0 10 C 120 4, 210 16, 330 9 S 560 2, 690 11 S 930 18, 1060 8 S 1160 6, 1200 12 L1200 24 L0 24 Z"
        fill={color}
        filter="url(#tinta-4)"
      />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/*  Sello                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Un sello ya dado. La rotación y el alfa salen del índice, así que la misma
 * tarjeta se ve siempre igual, pero no hay dos sellos iguales entre sí.
 */
export function sellos(i: number): { rotate: number; opacity: number } {
  return {
    rotate: ((i * 137) % 17) - 8,
    opacity: 0.88 + ((i * 53) % 13) / 100,
  };
}
