"use client";

import { useState } from "react";
import Link from "next/link";
import type { PanelCard } from "@/lib/db-panel";
import type { ProgramType } from "@/lib/db";
import { formatPhoneAr } from "@/lib/ids";

const num = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
const filters = [
  { id: "todos", label: "Todos" },
  { id: "activos", label: "Visitaron en 30 días" },
  { id: "recuperar", label: "Para invitar a volver" },
];

export function ClientDirectory({
  rows,
  tipo,
  required,
  token,
  consumos,
}: {
  rows: PanelCard[];
  tipo: ProgramType;
  required: number;
  token: string;
  consumos: Record<string, number>;
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("todos");
  const [page, setPage] = useState(0);
  const normalize = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const matches = rows.filter((r) => {
    const textMatch = normalize(`${r.name} ${r.phone ?? ""}`).includes(
      normalize(search.trim()),
    );
    return (
      textMatch &&
      (filter === "todos" ||
        (filter === "activos" &&
          r.days_since_visit !== null &&
          r.days_since_visit <= 30) ||
        (filter === "recuperar" &&
          r.visits >= 2 &&
          r.days_since_visit !== null &&
          r.days_since_visit >= 21))
    );
  });
  const pages = Math.max(1, Math.ceil(matches.length / 15));
  const currentPage = Math.min(page, pages - 1);
  const label = {
    stamps: "Sellos",
    points: "Puntos",
    cashback: "Saldo a favor",
    giftcard: "Saldo disponible",
    discount: "Nivel",
    membership: "Consumos del mes",
  }[tipo];
  const benefit = (r: PanelCard) => {
    if (tipo === "stamps") return `${r.stamps} / ${required}`;
    if (tipo === "points") return num.format(r.points);
    if (tipo === "discount") return r.tier ?? "Sin nivel";
    if (tipo === "membership") return num.format(consumos[r.serial] ?? 0);
    return `$${num.format(r.balance)}`;
  };
  return (
    <section className="bp-directory">
      <div className="bp-directory-tools">
        <div>
          <label htmlFor="buscar-cliente">Buscar un cliente</label>
          <input
            id="buscar-cliente"
            type="search"
            placeholder="Nombre o teléfono"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
          />
        </div>
        <a
          className="bp-secondary"
          href={`/api/panel/${token}/clientes.csv`}
          download
        >
          Descargar clientes ↓
        </a>
      </div>
      <div className="bp-filters" role="group" aria-label="Filtrar clientes">
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => {
              setFilter(f.id);
              setPage(0);
            }}
          >
            {f.label}
          </button>
        ))}
      </div>
      <p className="bp-results" role="status">
        {matches.length}{" "}
        {matches.length === 1 ? "cliente encontrado" : "clientes encontrados"}
        {rows.length >= 1000
          ? " · Se muestran hasta 1.000 tarjetas recientes. El archivo descargable incluye todos tus clientes."
          : ""}
      </p>
      {matches.length ? (
        <div
          className="bp-table-scroll"
          tabIndex={0}
          role="region"
          aria-label="Lista de clientes"
        >
          <table>
            <thead>
              <tr>
                <th>Cliente</th>
                <th>Visitas totales</th>
                <th>{label}</th>
                <th>Última visita</th>
              </tr>
            </thead>
            <tbody>
              {matches
                .slice(currentPage * 15, (currentPage + 1) * 15)
                .map((r) => (
                  <tr key={r.serial}>
                    <td>
                      {/* El nombre lleva al historial. Es donde el dueño va a
                          tocar cuando alguien le diga "yo tenía nueve sellos", y
                          es un link de verdad para que se pueda abrir en otra
                          pestaña o mandárselo por WhatsApp a uno mismo. */}
                      <Link
                        href={`/panel/${token}?vista=clientes&cliente=${r.serial}`}
                        className="bp-text-link"
                        style={{ fontWeight: 700 }}
                      >
                        {r.name}
                      </Link>
                      <small>
                        {r.phone ? formatPhoneAr(r.phone) : "Sin teléfono"}
                      </small>
                    </td>
                    <td>{num.format(r.visits)}</td>
                    <td>
                      <span className="bp-tag">{benefit(r)}</span>
                    </td>
                    <td>
                      {r.days_since_visit === null
                        ? "Todavía no visitó"
                        : r.days_since_visit === 0
                          ? "Hoy"
                          : `Hace ${r.days_since_visit} días`}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="bp-empty">
          {rows.length
            ? "No encontramos clientes con esa búsqueda. Probá otro nombre o filtro."
            : "Tu lista empieza con la primera tarjeta. Compartí el QR de tu local para sumar clientes."}
        </p>
      )}
      {pages > 1 && (
        <div className="bp-pagination">
          <button
            type="button"
            disabled={currentPage === 0}
            onClick={() => setPage(currentPage - 1)}
          >
            Anterior
          </button>
          <span>
            Página {currentPage + 1} de {pages}
          </span>
          <button
            type="button"
            disabled={currentPage + 1 === pages}
            onClick={() => setPage(currentPage + 1)}
          >
            Siguiente
          </button>
        </div>
      )}
    </section>
  );
}
