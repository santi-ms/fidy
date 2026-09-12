/**
 * Panel de agencia.
 *
 * Es tu pantalla, no la del comercio. Responde dos cosas: cómo va cada cliente
 * que ya tenés, y cómo se da de alta uno nuevo sin tocar la base de datos.
 *
 * Lo segundo es lo que importa. Mientras dar de alta un comercio requiera SQL,
 * el negocio no pasa de tres clientes.
 */

import Link from "next/link";
import { listBusinesses, ultimaCorridaDeAvisos } from "@/lib/admin";
import { publicEnv } from "@/lib/env";
import { formatPhoneAr } from "@/lib/ids";
import { NewBusinessForm } from "./[token]/new-business-form";
import { DestrabarBoton } from "./[token]/destrabar-boton";
import { PlanSelect } from "./[token]/plan-select";
import { CartelesForm } from "./[token]/carteles-form";
import { SalirBoton } from "./salir-boton";
import { AccesosForm } from "./accesos-form";
import { listarUsuarios } from "@/lib/admin-auth";
import { listarCarteles } from "@/lib/carteles";


/** La zona va escrita: el servidor corre en UTC. */
const FECHA_CORTA = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Argentina/Buenos_Aires",
});

function daysSince(iso: string | null): number | null {
  if (!iso) return null;
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
}

/**
 * El tablero de agencia.
 *
 * Lo dibujan dos rutas: `/admin`, para quien entró con su mail y su contraseña,
 * y `/admin/{token}`, la llave de emergencia. Es el mismo tablero y por eso
 * vive acá y no adentro de una de las dos: tenerlo duplicado garantizaba que
 * una de las dos copias se quedara vieja.
 *
 * `token` sólo viene por el camino de emergencia. Los formularios lo mandan en
 * la cabecera cuando lo tienen; cuando no, las rutas de la API reconocen la
 * sesión por la cookie.
 */
export async function Tablero({
  token,
  quien,
  preview = false,
}: {
  token?: string;
  quien?: string;
  preview?: boolean;
}) {
  const businesses = preview ? [] : await listBusinesses();
  const usuarios = preview ? [] : await listarUsuarios();
  const carteles = preview ? [] : await listarCarteles();
  const corrida = preview ? null : await ultimaCorridaDeAvisos();

  /*
   * Los avisos automáticos, en una línea. Si no corrieron en dos días, en rojo:
   * el cron es diario, y dos días sin correr es que algo se rompió, no que se
   * atrasó. Es la única señal de que siguen saliendo; sin esto, el día que se
   * corten, el sitio sigue viéndose perfecto.
   */
  const horasSinCorrer = corrida ? (Date.now() - new Date(corrida.cuando!).getTime()) / 36e5 : null;
  const cronCaido = horasSinCorrer === null || horasSinCorrer > 48;
  const lineaDeAvisos = !corrida
    ? "Los avisos automáticos todavía no corrieron nunca."
    : `Avisos automáticos: última corrida hace ${
        horasSinCorrer! < 1
          ? "menos de una hora"
          : horasSinCorrer! < 24
            ? `${Math.round(horasSinCorrer!)} h`
            : `${Math.round(horasSinCorrer! / 24)} ${Math.round(horasSinCorrer! / 24) === 1 ? "día" : "días"}`
      } · ${corrida.enviados} ${corrida.enviados === 1 ? "enviado" : "enviados"}${
        corrida.fallados > 0 ? ` · ${corrida.fallados} ${corrida.fallados === 1 ? "falló" : "fallaron"}` : ""
      }`;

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
          <div style={{ textAlign: "right" }}>
            {quien ? (
              <>
                <p className="small muted" style={{ margin: "0 0 6px" }}>
                  {quien}
                </p>
                <SalirBoton />
              </>
            ) : (
              <p className="small muted" style={{ margin: 0, maxWidth: "24ch" }}>
                Entraste con la llave de emergencia. Creá tu acceso abajo y usá
                fidy.com.ar/admin de acá en adelante.
              </p>
            )}
          </div>
        </header>

        {/* --- Números --------------------------------------------------- */}
        <section className="admin-totals">
          <Total label="Clientes finales" value={totals.customers} />
          <Total label="Tarjetas emitidas" value={totals.cards} />
          <Total label="Visitas en 30 días" value={totals.scans} />
          <Total label="Premios entregados" value={totals.rewards} />
        </section>
        {!preview && (
          <p
            className="small"
            style={{
              margin: "-6px 0 22px",
              color: cronCaido ? "var(--rojo, #c0392b)" : "var(--ink-2, #666)",
              fontWeight: cronCaido ? 600 : 400,
            }}
          >
            {lineaDeAvisos}
            {cronCaido && corrida && " · hace más de dos días que no corren: revisá el cron en Vercel."}
          </p>
        )}

        {/* --- Salir a vender ------------------------------------------- */}
        <section className="admin-block">
          <h2>Salir a vender</h2>
          <p className="muted" style={{ margin: "0 0 10px" }}>
            Los comercios relevados de Google Maps y los usuarios de Instagram,
            con botón para escribirles y el registro compartido de a quién ya
            le escribió cada uno.
          </p>
          <Link className="btn" href="/admin/prospectos">
            Abrir la lista de prospectos
          </Link>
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

        {/* --- Accesos ----------------------------------------------------- */}
        <section className="admin-block">
          <h2>Quién entra acá</h2>
          <AccesosForm
            token={token}
            yo={quien}
            usuarios={usuarios.map((u) => ({
              id: u.id,
              email: u.email,
              nombre: u.nombre,
              tieneClave: Boolean(u.password_hash),
              activo: u.activo,
              ultimoAcceso: u.ultimo_acceso_at
                ? FECHA_CORTA.format(new Date(u.ultimo_acceso_at))
                : null,
            }))}
          />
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
                          {/* El cobro, si lo hay. "authorized" es que paga solo por
                              Mercado Pago; cualquier otro estado es algo que
                              mirar. Y los datos de la factura, que son lo que
                              hace falta para hacerla desde AFIP sin salir a
                              pedirlos. */}
                          {b.mp_status && (
                            <div className="sub">
                              {b.mp_status === "authorized" ? (
                                <span className="pill pill-ok">paga por MP</span>
                              ) : (
                                <span className="pill pill-warn">MP: {b.mp_status}</span>
                              )}
                              {b.paid_until && ` · hasta ${new Date(b.paid_until).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" })}`}
                            </div>
                          )}
                          {b.cuit && (
                            <div className="sub" style={{ wordBreak: "break-word" }}>
                              Factura {b.iva_condicion === "responsable_inscripto" ? "A" : "B"} ·{" "}
                              {b.legal_name} · CUIT {b.cuit}
                              {b.factura_email && ` · ${b.factura_email}`}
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
