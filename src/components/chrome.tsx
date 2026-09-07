/**
 * Encabezado y pie del sitio público.
 *
 * Los datos de soporte del pie no son decoración: Google exige que el sitio
 * muestre correo, teléfono y una página de ayuda antes de dar acceso de
 * publicación, y el revisor entra a mirarlos.
 *
 * "Soporte" salió del encabezado y quedó sólo acá abajo. En una página de
 * venta, un link a soporte arriba manda tráfico afuera justo cuando el
 * visitante estaba por decidir; y el revisor de Google lo busca en el pie, que
 * es donde está.
 */

import { brand, waLink } from "@/lib/brand";
import { formatPhoneAr } from "@/lib/ids";

const CTA = "Hola, quiero información sobre el sistema de fidelidad para mi negocio.";

/**
 * El logotipo. Es una imagen y no texto porque las letras son propias, no
 * salen de ninguna tipografía instalada.
 */
function Marca({ className }: { className?: string }) {
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      className={`brand ${className ?? ""}`}
      src="/marca/fidy.png"
      alt={brand.name}
      width={170}
      height={90}
    />
  );
}

export function Nav() {
  return (
    <nav className="nav">
      <div className="container nav-inner">
        <a href="/" aria-label={`${brand.name}, inicio`}>
          <Marca />
        </a>
        <div className="nav-links">
          {/* El id real de la sección es `como-funciona`. Antes el enlace
              apuntaba acá y la sección se llamaba `funciona`: el segundo link
              más clickeado de la página no iba a ningún lado. */}
          <a href="/#como-funciona">Cómo funciona</a>
          <a href="/#precio">Precio</a>
          <a href="/#hero">Probar la tarjeta</a>
          <a className="btn-ember" href={waLink(CTA)}>
            Escribinos
          </a>
        </div>
      </div>
    </nav>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <Marca />
            <p style={{ maxWidth: "34ch", marginTop: "var(--s3)", color: "var(--ink-2)" }}>
              Programa de fidelidad digital para comercios. {brand.location}.
            </p>
          </div>

          <div>
            <h3>Producto</h3>
            <ul>
              <li>
                <a href="/#como-funciona">Cómo funciona</a>
              </li>
              <li>
                <a href="/#precio">Precio</a>
              </li>
              <li>
                <a href="/#preguntas">Preguntas frecuentes</a>
              </li>
              <li>
                <a href="/vs/tarjeta-de-carton">Contra la tarjeta de cartón</a>
              </li>
              <li>
              </li>
            </ul>
          </div>

          <div>
            <h3>Ayuda</h3>
            <ul>
              <li>
                <a href="/soporte">Centro de soporte</a>
              </li>
              {brand.email && (
                <li>
                  <a href={`mailto:${brand.email}`}>{brand.email}</a>
                </li>
              )}
              {brand.phone && (
                <li>
                  <a href={`tel:${brand.phone}`}>{formatPhoneAr(brand.phone)}</a>
                </li>
              )}
            </ul>
          </div>

          <div>
            <h3>Legal</h3>
            <ul>
              <li>
                <a href="/privacidad">Política de privacidad</a>
              </li>
              <li>
                <a href="/terminos">Términos del servicio</a>
              </li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <span>
            {brand.legalName || brand.name} · {brand.location}
          </span>
          <span className="footer-nota">
            Las capturas de esta página son del panel real, no son maquetas.
          </span>
        </div>
      </div>
    </footer>
  );
}
