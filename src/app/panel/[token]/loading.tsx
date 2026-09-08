import "./panel.css";

/**
 * La navegación del panel es dinámica porque valida la sesión y consulta la
 * base. Este fallback mantiene la estructura visible mientras llega la nueva
 * sección, en vez de dejar la pantalla congelada durante la navegación.
 */
export default function Loading() {
  return (
    <div className="business-panel bp-loading" aria-busy="true">
      <aside className="bp-sidebar" aria-hidden="true">
        <div className="bp-loading-logo" />
        <div className="bp-loading-business">
          <div className="bp-loading-avatar" />
          <div>
            <div className="bp-loading-line bp-loading-line-wide" />
            <div className="bp-loading-line bp-loading-line-short" />
          </div>
        </div>
        <div className="bp-loading-line bp-loading-line-label" />
        <div className="bp-loading-nav">
          {Array.from({ length: 6 }, (_, index) => (
            <div className="bp-loading-nav-item" key={index}>
              <div className="bp-loading-icon" />
              <div className="bp-loading-line" />
            </div>
          ))}
        </div>
      </aside>
      <main className="bp-main">
        <div className="bp-topbar">
          <div className="bp-loading-line bp-loading-line-topbar" />
        </div>
        <div className="bp-content">
          <div className="bp-loading-heading">
            <div className="bp-loading-line bp-loading-line-title" />
            <div className="bp-loading-line bp-loading-line-description" />
          </div>
          <div className="bp-loading-card" />
          <div className="bp-loading-card bp-loading-card-tall" />
        </div>
      </main>
    </div>
  );
}
