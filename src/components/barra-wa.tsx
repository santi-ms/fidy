"use client";

/**
 * La barra fija de WhatsApp, sólo en celular.
 *
 * Aparece recién cuando el hero se fue de pantalla, y se esconde mientras la
 * boleta del precio está a la vista: si se quedara puesta taparía el botón que
 * de verdad importa con una copia peor de sí mismo.
 */

import { useEffect, useState } from "react";
import { WhatsApp } from "./iconos";

export function BarraWhatsApp({ precio, href }: { precio: string; href: string }) {
  const [visible, setVisible] = useState(false);
  const [tapando, setTapando] = useState(false);

  useEffect(() => {
    const hero = document.getElementById("hero");
    const boleta = document.getElementById("boleta");
    if (!hero) return;

    const obsHero = new IntersectionObserver(
      ([e]) => setVisible(!e.isIntersecting),
      { rootMargin: "-40px" }
    );
    obsHero.observe(hero);

    let obsBoleta: IntersectionObserver | undefined;
    if (boleta) {
      obsBoleta = new IntersectionObserver(([e]) => setTapando(e.isIntersecting));
      obsBoleta.observe(boleta);
    }

    return () => {
      obsHero.disconnect();
      obsBoleta?.disconnect();
    };
  }, []);

  return (
    <div className="barra-wa" data-visible={visible && !tapando} aria-hidden={!visible || tapando}>
      <div className="barra-wa-precio">
        <b>{precio}</b>
        <span>por mes</span>
      </div>
      <a className="btn-ember" href={href} tabIndex={visible && !tapando ? 0 : -1}>
        <WhatsApp size={18} />
        Escribinos
      </a>
    </div>
  );
}
