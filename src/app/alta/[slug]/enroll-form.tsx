"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function EnrollForm({ slug, programId }: { slug: string; programId: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [birthday, setBirthday] = useState("");
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSending(true);

    try {
      const res = await fetch("/api/enroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug,
          programId,
          name,
          phone,
          birthday: birthday || undefined,
          consent,
        }),
      });

      const data = (await res.json()) as
        | { ok: true; serial: string; cardUrl: string }
        | { ok: false; error: string };

      if (!data.ok) {
        setError(data.error);
        setSending(false);
        return;
      }

      router.push(data.cardUrl);
    } catch {
      setError("No se pudo conectar. Revisá la señal y probá de nuevo.");
      setSending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="card" style={{ padding: 24 }}>
      <div className="stack" style={{ gap: 18 }}>
        <div className="field">
          <label htmlFor="name">Tu nombre</label>
          <input
            id="name"
            name="name"
            type="text"
            autoComplete="given-name"
            required
            minLength={2}
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ana"
          />
        </div>

        <div className="field">
          <label htmlFor="phone">Celular</label>
          <input
            id="phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="11 2345-6789"
          />
          <span className="hint">Con este número reconocemos tu tarjeta.</span>
        </div>

        <div className="field">
          <label htmlFor="birthday">Cumpleaños (opcional)</label>
          <input
            id="birthday"
            name="birthday"
            type="date"
            value={birthday}
            onChange={(e) => setBirthday(e.target.value)}
          />
          <span className="hint">Para mandarte algo el día que cumplís.</span>
        </div>

        <label className="checkbox">
          <input
            id="consent"
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            required
          />
          <span>
            Acepto recibir comunicaciones del comercio y que mis datos se usen
            para el programa de fidelidad. Puedo pedir la baja cuando quiera.
          </span>
        </label>

        {error && (
          <p className="error" role="alert" style={{ margin: 0, color: "var(--danger)" }}>
            {error}
          </p>
        )}

        <button
          type="submit"
          className="btn btn-accent btn-block"
          disabled={sending || !consent}
        >
          {sending ? "Creando tu tarjeta..." : "Quiero mi tarjeta"}
        </button>
      </div>
    </form>
  );
}
