/**
 * Centro de soporte.
 *
 * Google exige una URL de soporte con datos de contacto visibles para aprobar
 * el perfil de negocio. Esta es esa página, y además sirve de verdad: responde
 * las preguntas que llegan por WhatsApp diez veces por semana.
 */

import type { Metadata } from "next";
import { brand, waLink, formattedPrice } from "@/lib/brand";
import { formatPhoneAr } from "@/lib/ids";
import { Nav, Footer } from "@/components/chrome";
import { TutorialesFidy } from "@/components/tutoriales-fidy";

export const metadata: Metadata = {
  title: "Soporte",
  description:
    "Ayuda para comercios y clientes. Cómo guardar la tarjeta, cómo sumar sellos y cómo contactarnos.",
};

export default function Soporte() {
  const price = formattedPrice();

  return (
    <>
      <Nav />

      <main className="section">
        <div className="container narrow-mid">
          <span className="eyebrow">Soporte</span>
          <h1 style={{ marginBottom: 12 }}>¿En qué te damos una mano?</h1>
          <p className="lede" style={{ marginBottom: 32 }}>
            Escribinos y te contestamos. Somos un equipo chico, así que te
            responde alguien que conoce el sistema.
          </p>
        </div>

        <TutorialesFidy completo />

        <div className="container narrow-mid">

          {/* Contacto */}
          <div className="contact-grid">
            {brand.whatsapp && (
              <a className="contact-card" href={waLink("Hola, necesito ayuda con mi programa de fidelidad.")}>
                <h3>WhatsApp</h3>
                <p className="muted small">La vía más rápida. Lunes a viernes, de 9 a 18.</p>
                <span className="link">
                  {brand.phone ? formatPhoneAr(brand.phone) : "Escribinos"}
                </span>
              </a>
            )}

            {brand.email && (
              <a className="contact-card" href={`mailto:${brand.email}`}>
                <h3>Correo</h3>
                <p className="muted small">Para consultas más largas o para mandar archivos.</p>
                <span className="link">{brand.email}</span>
              </a>
            )}

            {brand.phone && (
              <a className="contact-card" href={`tel:${brand.phone}`}>
                <h3>Teléfono</h3>
                <p className="muted small">Si preferís hablar. Lunes a viernes, de 9 a 18.</p>
                <span className="link">{formatPhoneAr(brand.phone)}</span>
              </a>
            )}
          </div>

          {/* Para clientes */}
          <h2 style={{ marginTop: 48 }}>Si sos cliente de un comercio</h2>

          <div className="faq">
            <details>
              <summary>¿Cómo guardo mi tarjeta en el celular?</summary>
              <div>
                Escaneá con la cámara el código QR que está en el mostrador.
                Se abre una página, ponés tu nombre y tu celular, y aparece un
                botón para agregarla a tu billetera. En Android va a Google
                Wallet y en iPhone a Apple Wallet. No hay que instalar nada.
              </div>
            </details>

            <details>
              <summary>Cambié de celular y perdí la tarjeta</summary>
              <div>
                No perdiste nada: tus sellos están guardados. Volvé a escanear
                el QR del local y registrate con el mismo número de celular.
                Te va a devolver la misma tarjeta con los sellos que tenías.
              </div>
            </details>

            <details>
              <summary>No me suma los sellos</summary>
              <div>
                Puede ser que el local haya puesto un tiempo mínimo entre
                sellos para evitar que se cargue dos veces la misma compra. Si
                pasó bastante y sigue sin sumar, mostrale tu código al
                encargado y que nos escriba.
              </div>
            </details>

            <details>
              <summary>No quiero recibir más avisos</summary>
              <div>
                Podés borrar la tarjeta desde la billetera de tu celular y
                dejás de recibir todo. Si además querés que borremos tus datos,
                escribinos {brand.email ? <>a {brand.email}</> : "por WhatsApp"}{" "}
                y lo hacemos. Es tu derecho por la Ley 25.326.
              </div>
            </details>
          </div>

          {/* Para comercios */}
          <h2 style={{ marginTop: 48 }}>Si tenés un comercio</h2>

          <div className="faq">
            <details>
              <summary>¿Cómo empiezo?</summary>
              <div>
                Escribinos y lo dejamos andando en una semana. Nosotros
                configuramos tu programa, diseñamos la tarjeta con tu marca y
                te damos el cartel del mostrador listo para imprimir.
                {price && <> El abono mensual es de {price}, IVA incluido, por local. <a href="/precios">Ver todos los planes</a>.</>}
              </div>
            </details>

            <details>
              <summary>¿Cómo carga los sellos mi empleado?</summary>
              <div>
                Abre una página desde su propio celular y escanea el código del
                cliente. No hace falta instalar nada ni comprar ningún lector.
                Cada empleado tiene un PIN, así queda registrado quién cargó
                cada sello.
              </div>
            </details>

            <details>
              <summary>¿Dónde veo a mis clientes?</summary>
              <div>
                Tenés un panel con un link propio, que conviene guardar en
                favoritos. Ahí ves cuántos clientes tenés, quiénes son los que
                más vuelven, y sobre todo quiénes se están yendo, con un botón
                para escribirles por WhatsApp.
              </div>
            </details>

            <details>
              <summary>¿Puedo exportar mis datos?</summary>
              <div>
                Sí, cuando quieras. Los datos de tus clientes son tuyos. Podés
                exportarlos desde tu panel a un archivo que abre en Excel. Si necesitás ayuda, escribinos.
              </div>
            </details>

            <details>
              <summary>Quiero dar de baja el servicio</summary>
              <div>
                No hay permanencia. Avisanos y lo damos de baja. Antes te
                mandamos la base de tus clientes para que no pierdas nada.
              </div>
            </details>
          </div>

          <div className="note" style={{ marginTop: 40 }}>
            <p style={{ margin: 0 }}>
              ¿No encontraste lo que buscabas?{" "}
              {brand.whatsapp ? (
                <a href={waLink("Hola, tengo una consulta.")}>Escribinos por WhatsApp</a>
              ) : brand.email ? (
                <a href={`mailto:${brand.email}`}>Escribinos por correo</a>
              ) : (
                "Escribinos"
              )}{" "}
              y te contestamos.
            </p>
          </div>
        </div>
      </main>

      <Footer />
    </>
  );
}
