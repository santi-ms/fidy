/**
 * Los íconos de la portada.
 *
 * Dibujados acá y no traídos de una librería: son ocho glifos y no justifican
 * una dependencia, y sobre todo no quería el set de trazo fino de siempre, que
 * se reconoce a un metro y es parte de lo que hace que una página parezca
 * salida de una plantilla.
 *
 * Una sola familia y un solo grosor de trazo — 1,75 — en toda la página. Van
 * al costado del texto, nunca apilados arriba de un título: el ícono grande
 * centrado sobre un heading es el gesto más repetido del catálogo de páginas
 * generadas.
 */

const base = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  focusable: false,
};

type P = { size?: number; className?: string };

/** Cafeterías. */
export function Cafe({ size = 20, className }: P) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M4 8.5h11.5v6.5a4.5 4.5 0 0 1-4.5 4.5H8.5A4.5 4.5 0 0 1 4 15Z" />
      <path d="M15.5 10.5h1.2a2.6 2.6 0 0 1 0 5.2h-1.2" />
      <path d="M7.3 2.6v2.2M11 2.6v2.2" />
    </svg>
  );
}

/** Heladerías. */
export function Helado({ size = 20, className }: P) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M7.4 10.2a4.6 4.6 0 0 1 9.2 0" />
      <path d="M6.6 10.2h10.8L12 21.4Z" />
      <path d="M8.6 14.4h6.8" />
    </svg>
  );
}

/** Barberías. */
export function Tijera({ size = 20, className }: P) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <circle cx="6.2" cy="6.2" r="2.6" />
      <circle cx="6.2" cy="17.8" r="2.6" />
      <path d="M8.4 7.7 19.6 18.4M19.6 5.6 8.4 16.3" />
    </svg>
  );
}

/** Peluquerías. */
export function Brillo({ size = 20, className }: P) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M10.5 2.8 12.3 7.4 16.9 9.2 12.3 11 10.5 15.6 8.7 11 4.1 9.2 8.7 7.4Z" />
      <path d="M17.6 14.6 18.6 17.2 21.2 18.2 18.6 19.2 17.6 21.8 16.6 19.2 14 18.2 16.6 17.2Z" />
    </svg>
  );
}

/** Petshops. */
export function Huella({ size = 20, className }: P) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <ellipse cx="7.2" cy="8.4" rx="2.1" ry="2.5" />
      <ellipse cx="12.4" cy="6.4" rx="2.1" ry="2.6" />
      <ellipse cx="17.4" cy="9" rx="2" ry="2.4" />
      <path d="M12.2 12.2c-2.6 0-4.6 2.1-5.3 4.3-.6 2 .8 3.9 2.9 3.9h4.9c2.1 0 3.5-1.9 2.9-3.9-.7-2.2-2.7-4.3-5.4-4.3Z" />
    </svg>
  );
}

/** Restaurantes. */
export function Cubiertos({ size = 20, className }: P) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M7 3v7M4.5 3v4.5A2.5 2.5 0 0 0 7 10a2.5 2.5 0 0 0 2.5-2.5V3M7 10v11" />
      <path d="M16.8 3c-2 1.8-2.8 4.2-2.8 7.1 0 1.6 1.2 2.9 2.8 2.9h1.1V3ZM17.9 13v8" />
    </svg>
  );
}

/** Gimnasios. */
export function Pesa({ size = 20, className }: P) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M3.4 9.4v5.2M6.6 7v10M17.4 7v10M20.6 9.4v5.2M6.6 12h10.8" />
    </svg>
  );
}

/** Lavaderos de autos. */
export function Auto({ size = 20, className }: P) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="m4 14 1.7-5.1A2.2 2.2 0 0 1 7.8 7.4h8.4a2.2 2.2 0 0 1 2.1 1.5L20 14" />
      <path d="M3.2 14h17.6v4.4H3.2zM6 18.4V21M18 18.4V21M6.5 16.2h.1M17.4 16.2h.1" />
      <path d="M7 3.2c0 1.1-.9 2-2 2s-2-.9-2-2c0-.8 1.1-2.1 2-3.1.9 1 2 2.3 2 3.1ZM21 5.2c0 .9-.7 1.6-1.6 1.6s-1.6-.7-1.6-1.6c0-.6.9-1.7 1.6-2.5.7.8 1.6 1.9 1.6 2.5Z" />
    </svg>
  );
}

/** Gift card, la séptima ficha de la tira. */
export function Regalo({ size = 20, className }: P) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M3.6 11.6h16.8v8.2a1.6 1.6 0 0 1-1.6 1.6H5.2a1.6 1.6 0 0 1-1.6-1.6Z" />
      <path d="M2.6 7.6h18.8v4H2.6zM12 7.6v13.8" />
      <path d="M12 7.6S10.4 2.6 7.9 2.6a2.5 2.5 0 0 0 0 5M12 7.6s1.6-5 4.1-5a2.5 2.5 0 0 1 0 5" />
    </svg>
  );
}

/** El tilde del microcopy del hero. */
export function Tilde({ size = 16, className }: P) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="m4.6 12.4 4.8 4.8L19.4 6.6" />
    </svg>
  );
}

/** La flecha del link al precio. */
export function FlechaAbajo({ size = 16, className }: P) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M7 7 17 17M17 9.4V17H9.4" />
    </svg>
  );
}

/** El glifo de WhatsApp, de Simple Icons (CC0). Marca, no ícono de interfaz. */
export function WhatsApp({ size = 18, className }: P) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z" />
    </svg>
  );
}
