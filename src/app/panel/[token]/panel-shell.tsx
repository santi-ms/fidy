import Link from "next/link";
import Image from "next/image";
import { SalirBoton } from "./salir-boton";

export const panelViews = {
  resumen: {
    title: "Tu negocio, de un vistazo",
    description:
      "Cómo viene tu programa y qué podés hacer para que tus clientes vuelvan.",
  },
  clientes: {
    title: "Tus clientes",
    description:
      "Conocé quién vuelve, quién necesita un recordatorio y cómo va su tarjeta.",
  },
  actividad: {
    title: "Actividad del negocio",
    description:
      "Las últimas visitas y beneficios registrados, con fecha y responsable.",
  },
  premios: {
    title: "Premios y beneficios",
    description: "Seguí lo que ganan tus clientes y lo que ya recibieron.",
  },
  programa: {
    title: "Tu programa de fidelidad",
    description:
      "Definí el beneficio, personalizá tu tarjeta y configurá los avisos automáticos.",
  },
  configuracion: {
    title: "Configuración y material",
    description:
      "Los datos de tu local y las herramientas para usar Fidy en el mostrador.",
  },
};
export type PanelView = keyof typeof panelViews;
const items: { id: PanelView; label: string; icon: string }[] = [
  {
    id: "resumen",
    label: "Resumen",
    icon: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  },
  {
    id: "clientes",
    label: "Clientes",
    icon: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M17 4a4 4 0 0 1 0 8 M22 21v-2a4 4 0 0 0-3-3.87",
  },
  { id: "actividad", label: "Actividad", icon: "M3 12h4l3-8 4 16 3-8h4" },
  {
    id: "premios",
    label: "Premios y beneficios",
    icon: "M3 8h18v4H3z M5 12v9h14v-9 M12 8v13 M12 8H8a3 3 0 1 1 3-3z M12 8h4a3 3 0 1 0-3-3z",
  },
  {
    id: "programa",
    label: "Mi programa",
    icon: "M3 5h18v14H3z M3 10h18 M7 15h4",
  },
  {
    id: "configuracion",
    label: "Configuración",
    icon: "M4 7h16 M4 17h16 M8 4v6 M16 14v6",
  },
];

export function PanelShell({
  children,
  name,
  token,
  view,
  capture,
}: {
  children: React.ReactNode;
  name: string;
  token: string;
  view: PanelView;
  capture: boolean;
}) {
  return (
    <div
      className={`business-panel${capture ? " business-panel-capture" : ""}`}
    >
      <a className="bp-skip" href="#contenido-panel">
        Saltar al contenido
      </a>
      {!capture && (
        <aside className="bp-sidebar">
          <Link
            className="bp-brand"
            href={`/panel/${token}`}
            prefetch={true}
            aria-label="Fidy, resumen del negocio"
          >
            <Image
              src="/marca/fidy.png"
              alt="Fidy"
              width={84}
              height={48}
              priority
            />
          </Link>
          <div className="bp-business">
            <span className="bp-avatar">{name.slice(0, 1)}</span>
            <div>
              <strong>{name}</strong>
              <span>Panel del negocio</span>
            </div>
          </div>
          <p className="bp-nav-label">TU ESPACIO</p>
          <nav aria-label="Panel del negocio">
            {items.map((item) => (
              <Link
                key={item.id}
                href={`/panel/${token}?vista=${item.id}`}
                prefetch={true}
                aria-current={view === item.id ? "page" : undefined}
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d={item.icon} />
                </svg>
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="bp-sidebar-bottom">
            <a href="/soporte">
              ¿Necesitás una mano? <span aria-hidden="true">↗</span>
            </a>
            <SalirBoton />
          </div>
        </aside>
      )}
      <main className="bp-main" id="contenido-panel">
        <header className="bp-topbar">
          <span>
            {capture ? name : "Mi negocio"} <span aria-hidden="true">/</span>{" "}
            {items.find((i) => i.id === view)?.label}
          </span>
          <span className="bp-private">Espacio de gestión</span>
          {!capture && (
            <span className="bp-mobile-account">
              <SalirBoton />
            </span>
          )}
        </header>
        <div className="bp-content">
          <header className="bp-heading">
            <div>
              <p className="bp-eyebrow">{name}</p>
              <h1>{panelViews[view].title}</h1>
              <p>{panelViews[view].description}</p>
            </div>
            {!capture && (
              <a className="bp-primary" href="/scan">
                <span aria-hidden="true">▣</span> Abrir escáner
              </a>
            )}
          </header>
          {children}
        </div>
      </main>
    </div>
  );
}
