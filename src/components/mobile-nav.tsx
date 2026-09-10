"use client";

import { useRef } from "react";
import s from "./marketing.module.css";

export function MobileNav({ demoDisponible }: { demoDisponible: boolean }) {
  const menu = useRef<HTMLDetailsElement>(null);
  function cerrar() { if (menu.current) menu.current.open = false; }
  return <details className={s.mobileMenu} ref={menu} onKeyDown={e => { if (e.key === "Escape") { cerrar(); menu.current?.querySelector("summary")?.focus(); } }}>
    <summary>Menú</summary>
    <div className={s.mobileLinks} onClick={e => { if ((e.target as Element).closest("a")) cerrar(); }}>
      <a href="/#como-funciona">Cómo funciona</a>
      <a href="/#para-tu-negocio">Para tu negocio</a>
      <a href="/precios">Precios</a>
      <a href={demoDisponible ? "/#probar" : "/#como-funciona"}>Probar la tarjeta</a>
      <a href="/comparar">Comparar opciones</a>
      <a href="/soporte#tutoriales">Guías y ayuda</a>
      <a href="/panel/entrar">Entrar a mi panel</a>
    </div>
  </details>;
}
