"use client";
import { useState } from "react";
import { Loader2, LockKeyhole } from "lucide-react";

export default function LoginPage() {
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (res.ok) {
      const next = new URLSearchParams(window.location.search).get("next");
      window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
    } else {
      const data = await res.json().catch(() => null);
      setErr(data?.error ?? "Connexion impossible");
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-forest px-6 text-paper">
      <form onSubmit={submit} className="w-full max-w-xs space-y-6">
        <div>
          <p className="font-heading text-6xl font-extrabold tracking-tight">fina</p>
          <p className="mt-2 opacity-80">Tes dépenses, tes envies, tes prévisions.</p>
        </div>
        <label className="block">
          <span className="mb-1.5 flex items-center gap-1.5 text-sm opacity-80">
            <LockKeyhole size={14} /> Mot de passe
          </span>
          <input
            type="password"
            autoFocus
            autoComplete="current-password"
            className="w-full rounded-xl border border-paper/30 bg-paper/10 px-4 py-3 text-paper outline-none placeholder:text-paper/40 focus:border-paper"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {err && <p className="rounded-xl bg-paper px-4 py-2.5 text-sm font-medium text-danger">{err}</p>}
        <button disabled={busy || !password} className="btn w-full bg-paper text-forest">
          {busy && <Loader2 size={18} className="animate-spin" />} Entrer
        </button>
      </form>
    </main>
  );
}
