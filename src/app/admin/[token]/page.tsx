/**
 * Panel de agencia.
 *
 * Es tu pantalla, no la del comercio. Responde dos cosas: cómo va cada cliente
 * que ya tenés, y cómo se da de alta uno nuevo sin tocar la base de datos.
 *
 * Lo segundo es lo que importa. Mientras dar de alta un comercio requiera SQL,
 * el negocio no pasa de tres clientes.
 */

import { notFound } from "next/navigation";
import { adminTokenIsValid, listBusinesses } from "@/lib/admin";
import { publicEnv } from "@/lib/env";
import { formatPhoneAr } from "@/lib/ids";
import { NewBusinessForm } from "./new-business-form";
import { DestrabarBoton } from "./destrabar-boton";
import { PlanSelect } from "./plan-select";
import { CartelesForm } from "./carteles-form";
import { listarCarteles } from "@/lib/carteles";

export const dynamic = "force-dynamic";
export const metadata = { title: "Panel de agencia" };

function daysSince(iso: string | null): number | null {
  if (!iso) return null;
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
}

export default async function AdminPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const preview =
    process.env.NODE_ENV === "development" &&
    process.env.ADMIN_PREVIEW === "1" &&
    !process.env.DATABASE_URL;
  if (!preview && !adminTokenIsValid(token)) notFound();

  // Permite inspeccionar la interfaz en un clon nuevo sin exigir una base de
  // datos ni crear datos de prueba. Este bypass sólo existe en `next dev` y
  // requiere activarse explícitamente con ADMIN_PREVIEW=1.
  const businesses = preview ? [] : await listBusinesses();
  const carteles = preview ? [] : await listarCarteles();

  const totals = businesses.reduce(
    (acc, b) => ({
      customers: acc.customers + Number(b.customers),
      cards: acc.cards + Number(b.cards),
      scans: acc.scans + Number(b.scans_30d),
      rewards: acc.rewards + Number(b.rewards),
    }),
    { customers: 0, cards: 0, scans: 0, rewards: 0 }
  );

  const activos = businesses.filter((b) => b.status === "active").length;

  return (
    <main className="admin">
      <div className="container">
        <header className="admin-head">
          <div>
            <h1>Tus comercios</h1>
            <p className="muted">
              {businesses.length} cargados · {activos} pagando ·{" "}
              {totals.customers} clientes finales
            </p>
          </div>
        </header>

        {/* --- Números --------------------------------------------------- */}
        <section className="admin-totals">
          <Total label="Clientes finales" value={totals.customers} />
          <Total label="Tarjetas emitidas" value={totals.cards} />
          <Total label="Visitas en 30 días" value={totals.scans} />
          <Total label="Premios entregados" value={totals.rewards} />
        </section>

        {/* --- Alta ------------------------------------------------------ */}
        <section className="admin-block">
          <h2>Dar de alta un comercio</h2>
          <p className="muted small">
            Se crea el comercio, su programa, un empleado con PIN, las tres
            campañas automáticas y la clase en Google Wallet. Después te queda
            el link del panel y el del cartel para mandarle por WhatsApp.
          </p>
          <NewBusinessForm token={token} />
        </section>

        {/* --- Carteles -------------------------------------------------- */}
        <section className="admin-block">
          <h2>Carteles y stickers</h2>
          <CartelesForm
            token={token}
            carteles={carteles}
            comercios={businesses.map((b) => ({ id: b.id, name: b.name }))}
            siteUrl={publicEnv.siteUrl}
          />
        </section>

        {/* --- Listado --------------------------------------------------- */}
        <section className="admin-block">
          <h2>Cartera</h2>

          {businesses.length === 0 ? (
            <p className="muted">
              Todavía no cargaste ningún comercio. Usá el formulario de arriba.
            </p>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Comercio</th>
                    <th>Programa</th>
                    <th className="num">Clientes</th>
                    <th className="num">Visitas 30d</th>
                    <th>Última actividad</th>
                    <th>Google</th>
                    <th>Links</th>
                    <th>Plan y mail</th>
                  </tr>
                </thead>
                <tbody>
                  {businesses.map((b) => {
                    const d = daysSince(b.last_activity);
                    return (
                      <tr key={b.id}>
                        <td>
                          <span
                            className="dot"
                            style={{ background: b.brand_color }}
                            aria-hidden="true"
                          />
                          <b>{b.name}</b>
                          {/* Los que llegaron por /registro son los unicos que
                              nadie miro antes de que existieran, y cada uno ya
                              creo su clase permanente en Google. Van marcados
                              para poder revisarlos primero. */}
                          {b.self_signup && (
                            <span className="pill pill-warn" style={{ marginLeft: 8 }}>
                              se anotó solo
                            </span>
                          )}
                          {/* El nombre del local es el emisor de la clase en
                              Google. "Se anotó solo" + "se renombró" es el
                              patrón que hay que mirar antes que ningún otro. */}
                          {b.renamed_at &&
                            Date.now() - new Date(b.renamed_at).getTime() < 30 * 864e5 && (
                              <span className="pill pill-warn" style={{ marginLeft: 6 }}>
                                se renombró
                              </span>
                            )}
                          <span className="sub">
                            {b.phone ? formatPhoneAr(b.phone) : b.slug}
                          </span>
                        </td>
                        <td>
                          {b.program_name ?? "—"}
                          <span className="sub">{b.program_type ?? ""}</span>
                        </td>
                        <td className="num">{b.customers}</td>
                        <td className="num">{b.scans_30d}</td>
                        <td>
                          {d === null ? (
                            <span className="muted">sin uso</span>
                          ) : d === 0 ? (
                            "hoy"
                          ) : (
                            `hace ${d} d`
                          )}
                        </td>
                        <td>
                          {b.google_class_id ? (
                            <span className="pill pill-ok">lista</span>
                          ) : (
                            <span className="pill pill-warn">falta</span>
                          )}
                        </td>
                        <td className="links">
                          <a
                            href={`${publicEnv.siteUrl}/panel/${b.panel_token}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Panel
                          </a>
                          <a
                            href={`${publicEnv.siteUrl}/cartel/${b.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Cartel
                          </a>
                          <a
                            href={`${publicEnv.siteUrl}/alta/${b.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Alta
                          </a>
                          <DestrabarBoton
                            token={token}
                            businessId={b.id}
                            nombre={b.name}
                            tieneClave={Boolean(b.password_set_at)}
                          />
                        </td>
                        <td>
                          <PlanSelect token={token} businessId={b.id} actual={b.plan} />
                          {b.email && (
                            <div className="sub" style={{ wordBreak: "break-all" }}>
                              {b.email}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <p className="admin-warn small">
          Este link es la llave de toda tu cartera. Quien lo tenga ve los datos
          de todos tus comercios y puede dar de alta más. No lo compartas.
        </p>
      </div>
    </main>
  );
}

function Total({ label, value }: { label: string; value: number }) {
  return (
    <div className="admin-total">
      <span className="admin-total-value">{value}</span>
      <span className="admin-total-label">{label}</span>
    </div>
  );
}
