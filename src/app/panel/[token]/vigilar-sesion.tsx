"use client";

/**
 * Avisa cuando se cerró la sesión, en vez de dejar el panel mudo.
 *
 * El problema: las quince rutas que escriben ya devuelven `reason:
 * "sin_acceso"` cuando no hay sesión, y ninguno de los diecisiete formularios
 * lo miraba. Cada uno hacía `setError(data.error)` y listo, así que el dueño
 * veía una línea roja abajo de un campo —"Se cerró tu sesión…"— en una pantalla
 * que seguía mostrando sus trescientas tarjetas como si todo anduviera. No hay
 * botón, no hay link, no hay salida. Un dueño de café no concluye "se me venció
 * la sesión": concluye que Fidy se rompió, y llama por WhatsApp.
 *
 * Por qué se resuelve envolviendo `fetch` y no formulario por formulario: son
 * diecisiete lugares que sólo comparten esto, y ninguno tiene por qué saber de
 * sesiones. Puesto acá, cualquier pantalla que se agregue mañana ya queda
 * cubierta sin que nadie se acuerde de cubrirla.
 *
 * Y por qué avisa en vez de mandar derecho a la pantalla de entrar: el dueño
 * puede estar a mitad de escribir el texto de un premio. Echarlo de la página
 * le borra lo que escribió para resolverle un problema que no causó.
 */

import { useEffect } from "react";

export function VigilarSesion() {
  useEffect(() => {
    const original = window.fetch;
    let avisado = false;

    window.fetch = async (...args: Parameters<typeof fetch>) => {
      const res = await original(...args);

      // Sólo miramos lo nuestro, y sólo cuando el servidor ya dijo que no.
      // Clonar una respuesta grande de otro origen sería pagar por nada.
      if (res.status === 401 && new URL(res.url, location.origin).pathname.startsWith("/api/panel/")) {
        try {
          const copia = await res.clone().json();
          if (copia?.reason === "sin_acceso" && !avisado) {
            avisado = true;
            mostrarCartel();
          }
        } catch {
          // No era JSON. El error igual le llega al formulario.
        }
      }

      return res;
    };

    return () => {
      window.fetch = original;
    };
  }, []);

  return null;
}

/**
 * El cartel, escrito a mano en el DOM.
 *
 * Va así y no como estado de React porque quien detecta el problema es un
 * `fetch` envuelto, que puede dispararse desde cualquiera de los diecisiete
 * formularios. Subir esto a un estado compartido obligaría a meter un provider
 * y a que cada formulario lo consuma, que es exactamente el trabajo que este
 * archivo existe para evitar.
 */
function mostrarCartel() {
  if (document.getElementById("fidy-sesion-caida")) return;

  const barra = document.createElement("div");
  barra.id = "fidy-sesion-caida";
  barra.setAttribute("role", "alert");
  barra.style.cssText = [
    "position:fixed", "left:0", "right:0", "top:0", "z-index:9999",
    "background:#2b1a55", "color:#fff", "padding:14px 16px",
    "display:flex", "gap:12px", "align-items:center", "justify-content:center",
    "flex-wrap:wrap", "font-size:15px", "line-height:1.4",
    "box-shadow:0 2px 14px rgba(0,0,0,.28)",
  ].join(";");

  const texto = document.createElement("span");
  texto.textContent = "Se cerró tu sesión, así que lo último no se guardó.";

  const boton = document.createElement("a");
  boton.href = "/panel/entrar";
  boton.textContent = "Volver a entrar";
  boton.style.cssText = [
    "background:#fff", "color:#2b1a55", "padding:8px 16px",
    "border-radius:8px", "font-weight:600", "text-decoration:none",
    "white-space:nowrap",
  ].join(";");

  barra.append(texto, boton);
  document.body.prepend(barra);

  // Empujar la página hacia abajo. La barra va fija arriba de todo, así que sin
  // esto le tapa el encabezado: el dueño lee que se cerró la sesión y pierde de
  // vista el nombre de su propio local.
  document.body.style.paddingTop = `${barra.offsetHeight}px`;
}
