"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import cartel from "../../public/capturas/cartel.png";
import alta from "../../public/capturas/alta.png";
import tarjeta from "../../public/capturas/tarjeta.png";
import escaneo from "../../public/capturas/escaneo.png";
import styles from "./flujo-fidy.module.css";

const pasos = [
  {
    nombre: "Tu negocio", quien: "NOSOTROS LO PREPARAMOS",
    titulo: "Tu marca. Tu premio. Todo listo.",
    texto: "Nos pasás tu logo y elegís qué querés premiar. Te dejamos la tarjeta personalizada y el cartel para poner al lado de la caja.",
    resultado: "Tu programa empieza en el mostrador.",
    detalle: "Tarjeta digital + cartel con QR", imagen: cartel,
    alt: "Cartel real de Café Martínez con el QR para sumarse al programa",
  },
  {
    nombre: "Se suma", quien: "TU CLIENTE SE REGISTRA",
    titulo: "Un QR. Y ya es parte.",
    texto: "Tu cliente escanea el cartel, deja su nombre y celular, y acepta sumarse al programa. Todo desde su propio teléfono.",
    resultado: "El primer paso para que vuelva.",
    detalle: "Nombre, celular y listo", imagen: alta,
    alt: "Pantalla real de registro al programa de Café Martínez",
  },
  {
    nombre: "La guarda", quien: "LA TARJETA VA CON ÉL",
    titulo: "Siempre a mano. En su billetera.",
    texto: "La guarda en Google Wallet o Apple Wallet, al lado de las tarjetas del banco. No tiene que instalar una app de Fidy.",
    resultado: "Una tarjeta que no se pierde en un cajón.",
    detalle: "Google Wallet · Apple Wallet", imagen: tarjeta,
    alt: "Tarjeta real de Café Martínez, lista para guardar en la billetera del celular",
  },
  {
    nombre: "Vuelve", quien: "VOS REGISTRÁS LA COMPRA",
    titulo: "Una visita más. Un sello más.",
    texto: "Quien atiende escanea la tarjeta del cliente y registra la compra. Fidy actualiza sus sellos y, cuando completa la tarjeta, gana su premio.",
    resultado: "Y una buena razón para volver.",
    detalle: "La compra queda registrada", imagen: escaneo,
    alt: "Pantalla real del empleado para registrar una compra y sumar un sello",
  },
] as const;

const DURACION = 6500;

export function FlujoFidy() {
  const [activo, setActivo] = useState(0);
  const [reproducir, setReproducir] = useState(true);
  const [visible, setVisible] = useState(false);
  const [pestanaVisible, setPestanaVisible] = useState(true);
  const [menosMovimiento, setMenosMovimiento] = useState(true);
  const player = useRef<HTMLDivElement>(null);
  const corriendo = reproducir && visible && pestanaVisible && !menosMovimiento;
  const paso = pasos[activo];

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const preferencia = () => setMenosMovimiento(media.matches);
    const visibilidad = () => setPestanaVisible(!document.hidden);
    preferencia();
    visibilidad();
    media.addEventListener("change", preferencia);
    document.addEventListener("visibilitychange", visibilidad);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.intersectionRatio >= 0.6), { threshold: 0.6 });
    if (player.current) observer.observe(player.current);
    return () => {
      observer.disconnect();
      media.removeEventListener("change", preferencia);
      document.removeEventListener("visibilitychange", visibilidad);
    };
  }, []);

  useEffect(() => {
    if (!corriendo) return;
    const timer = window.setTimeout(() => {
      if (activo === pasos.length - 1) setReproducir(false);
      else setActivo(activo + 1);
    }, DURACION);
    return () => window.clearTimeout(timer);
  }, [activo, corriendo]);

  function elegir(indice: number) {
    setActivo(indice);
    setReproducir(false);
  }

  return (
    <section className={styles.section} id="como-funciona" aria-labelledby="flujo-titulo">
      <div className="container">
        <div className={styles.heading}>
          <div>
            <p className={styles.eyebrow}>DEL PRIMER HOLA A LA PRÓXIMA VISITA</p>
            <h2 id="flujo-titulo">Vos atendés.<br /><span>Fidy los acompaña.</span></h2>
          </div>
          <p>Lo dejamos andando nosotros.<br />Mirá cómo empieza una relación que se repite.</p>
        </div>

        <div className={styles.player} data-step={activo} data-playing={corriendo}>
          <ol className={styles.timeline} aria-label="Pasos de Fidy">
            {pasos.map((item, i) => (
              <li key={item.nombre} data-reached={i <= activo}>
                <button type="button" aria-current={activo === i ? "step" : undefined}
                  aria-controls="flujo-escena" onClick={() => elegir(i)}>
                  <span className={styles.number}>{i < activo ? "✓" : `0${i + 1}`}</span>
                  <span>{item.nombre}</span>
                </button>
              </li>
            ))}
          </ol>

          <div className={styles.scene} id="flujo-escena" aria-live={corriendo ? "off" : "polite"}>
            <div className={styles.story} key={activo}>
              <span className={styles.who}>{paso.quien}</span>
              <h3>{paso.titulo}</h3>
              <p>{paso.texto}</p>
              <div className={styles.result}><span aria-hidden="true">↳</span>{paso.resultado}</div>
              <span className={styles.sceneCount}>PASO 0{activo + 1} <span>/ 04</span></span>
            </div>

            <div className={styles.visual} ref={player}>
              <div className={styles.orbit} aria-hidden="true" />
              <span className={styles.visualLabel}>ASÍ SE VE EN FIDY</span>
              {pasos.map((item, i) => (
                <div key={item.nombre} className={`${styles.shot} ${styles[`shot${i}`]}`}
                  data-active={activo === i} aria-hidden={activo !== i}>
                  <Image src={item.imagen} alt={item.alt} sizes="(max-width: 600px) 220px, 360px" />
                  {(i === 1 || i === 3) && <span className={styles.scanLine} aria-hidden="true" />}
                </div>
              ))}
              <div className={styles.chip} key={`chip-${activo}`}>
                <span className={styles.chipIcon} aria-hidden="true">{activo === 3 ? "+1" : "✓"}</span>
                <div><small>{activo === 3 ? "CADA VISITA CUENTA" : "ASÍ DE SIMPLE"}</small><strong>{paso.detalle}</strong></div>
              </div>
              <span className={styles.countertop} aria-hidden="true" />
            </div>
          </div>

          <div className={styles.footer}>
            <p><span className={styles.statusDot} aria-hidden="true" />Una misma experiencia, de principio a fin.</p>
            <div className={styles.controls}>
              {!menosMovimiento && (
                <button type="button" className={styles.play} onClick={() => {
                  if (!reproducir && activo === pasos.length - 1) setActivo(0);
                  setReproducir(!reproducir);
                }} aria-label={reproducir ? "Pausar animación" : activo === 3 ? "Repetir animación" : "Reproducir animación"}>
                  <span aria-hidden="true">{reproducir ? "Ⅱ" : activo === 3 ? "↻" : "▷"}</span>
                  {reproducir ? "Pausar" : activo === 3 ? "Repetir" : "Reproducir"}
                </button>
              )}
              <button type="button" className={styles.arrow} aria-label="Paso anterior" disabled={activo === 0} onClick={() => elegir(activo - 1)}>←</button>
              <button type="button" className={styles.arrow} aria-label="Paso siguiente" disabled={activo === pasos.length - 1} onClick={() => elegir(activo + 1)}>→</button>
            </div>
          </div>
          <div className={styles.progress} aria-hidden="true"><span key={`${activo}-${corriendo}`} data-running={corriendo} /></div>
        </div>
        <p className={styles.caption}>Pantallas reales del producto. Del cartel a la tarjeta, sin instalar una app.</p>
      </div>
    </section>
  );
}
