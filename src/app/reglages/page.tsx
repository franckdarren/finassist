"use client";
import { useState } from "react";
import { Archive, Check, ChevronDown, ChevronUp, Download, LogOut, Plus, RotateCcw } from "lucide-react";
import type { Category } from "@/db/schema";
import { api, notifyChanged, useApi } from "@/lib/client";
import { fcfa, MAX_START_DAY } from "@/lib/format";
import { ErrorNote, MoneyInput, Segmented, Sheet } from "@/components/ui";
import { useShell } from "@/components/app-shell";

type Settings = { firstName: string; expectedIncome: number; savingsGoal: number; monthStartDay: number; openingBalance: number };

export default function SettingsPage() {
  const { data: settings } = useApi<Settings>("/api/settings");
  const { data: cats } = useApi<Category[]>("/api/categories?all=1");
  const [editing, setEditing] = useState<Category | "new" | null>(null);
  const [kind, setKind] = useState<"expense" | "income">("expense");

  const { toast } = useShell();
  const [reordering, setReordering] = useState(false);

  const list = (cats ?? []).filter((c) => c.kind === kind);
  const totalBudget = (cats ?? []).filter((c) => c.kind === "expense" && !c.archived).reduce((s, c) => s + (c.monthlyBudget ?? 0), 0);

  /** Déplace une catégorie d'un cran puis renumérote la liste (les nouvelles catégories ont toutes sortOrder = 0). */
  async function move(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    const ordered = [...list];
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    setReordering(true);
    try {
      await Promise.all(
        ordered.map((c, i) => (c.sortOrder === i ? null : api(`/api/categories/${c.id}`, { method: "PATCH", json: { sortOrder: i } }))),
      );
    } catch (e) {
      toast(e instanceof Error ? e.message : "Réorganisation impossible", "error");
    } finally {
      notifyChanged(); // recharge aussi après un échec partiel, pour afficher l'ordre réellement enregistré
      setReordering(false);
    }
  }

  return (
    <div className="space-y-8">
      <h1 className="font-heading text-2xl font-extrabold">Réglages</h1>

      {settings && <ProfileForm key={JSON.stringify(settings)} initial={settings} />}

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-lg font-bold">Catégories et budgets</h2>
          <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => setEditing("new")}>
            <Plus size={16} /> Catégorie
          </button>
        </div>
        <div className="mb-3 flex items-center justify-between gap-2">
          <Segmented
            value={kind}
            onChange={setKind}
            options={[
              { value: "expense", label: "Dépenses" },
              { value: "income", label: "Revenus" },
            ]}
          />
          {kind === "expense" && totalBudget > 0 && (
            <p className="text-sm text-muted">
              Budget total <strong className="num text-ink">{fcfa(totalBudget)}</strong>
            </p>
          )}
        </div>
        <ul className="divide-y divide-line overflow-hidden rounded-3xl bg-surface">
          {list.map((c, i) => (
            <li key={c.id} className="flex items-center">
              <span className="flex flex-col pl-2">
                <button
                  className="rounded p-0.5 text-muted hover:text-ink disabled:opacity-20"
                  aria-label={`Monter ${c.name}`}
                  disabled={i === 0 || reordering}
                  onClick={() => move(i, -1)}
                >
                  <ChevronUp size={16} />
                </button>
                <button
                  className="rounded p-0.5 text-muted hover:text-ink disabled:opacity-20"
                  aria-label={`Descendre ${c.name}`}
                  disabled={i === list.length - 1 || reordering}
                  onClick={() => move(i, 1)}
                >
                  <ChevronDown size={16} />
                </button>
              </span>
              <button onClick={() => setEditing(c)} className={`flex min-w-0 flex-1 items-center gap-3 py-3 pl-2 pr-4 text-left ${c.archived ? "opacity-50" : ""}`}>
                <span className="grid h-9 w-9 place-items-center rounded-xl text-lg" style={{ background: `color-mix(in oklab, ${c.color} 18%, transparent)` }}>
                  {c.icon}
                </span>
                <span className="flex-1 font-medium">
                  {c.name}
                  {c.archived && <span className="ml-2 text-xs text-muted">archivée</span>}
                </span>
                {c.kind === "expense" && (
                  <span className={`num text-sm ${c.monthlyBudget ? "" : "text-muted"}`}>{c.monthlyBudget ? `${fcfa(c.monthlyBudget)}/mois` : "Sans budget"}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="font-heading text-lg font-bold">Mes données</h2>
        <p className="text-sm text-muted">Tes données sont stockées dans ta base Neon. Garde une sauvegarde de temps en temps.</p>
        <div className="flex flex-wrap gap-2">
          <a href="/api/export" className="btn btn-ghost text-sm">
            <Download size={16} /> Sauvegarde complète (JSON)
          </a>
          <a href="/api/export?format=csv" className="btn btn-ghost text-sm">
            <Download size={16} /> Opérations (CSV)
          </a>
        </div>
      </section>

      <button
        className="btn btn-ghost text-sm text-danger"
        onClick={async () => {
          try {
            await api("/api/auth/logout", { method: "POST" });
            window.location.href = "/login";
          } catch (e) {
            toast(e instanceof Error ? e.message : "Déconnexion impossible", "error");
          }
        }}
      >
        <LogOut size={16} /> Se déconnecter
      </button>

      <CategorySheet cat={editing} defaultKind={kind} onClose={() => setEditing(null)} />
    </div>
  );
}

function ProfileForm({ initial }: { initial: Settings }) {
  const { toast } = useShell();
  const [f, setF] = useState<{
    firstName: string;
    expectedIncome: number | "";
    savingsGoal: number | "";
    monthStartDay: number;
    openingBalance: number | "";
  }>({
    firstName: initial.firstName,
    expectedIncome: initial.expectedIncome || "",
    savingsGoal: initial.savingsGoal || "",
    monthStartDay: initial.monthStartDay || 1,
    openingBalance: initial.openingBalance || "",
  });
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      await api("/api/settings", {
        method: "PUT",
        json: { ...f, expectedIncome: f.expectedIncome || 0, savingsGoal: f.savingsGoal || 0, openingBalance: f.openingBalance || 0 },
      });
      notifyChanged();
      toast("Réglages enregistrés");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Enregistrement impossible", "error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-3 rounded-3xl bg-surface p-4">
      <h2 className="font-heading text-lg font-bold">Profil</h2>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-muted">Prénom</span>
        <input className="field" value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-muted">Revenu mensuel habituel</span>
          <MoneyInput value={f.expectedIncome} onChange={(v) => setF({ ...f, expectedIncome: v })} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-muted">Objectif d&apos;épargne / mois</span>
          <MoneyInput value={f.savingsGoal} onChange={(v) => setF({ ...f, savingsGoal: v })} />
        </label>
      </div>
      <p className="text-xs text-muted">Fina s&apos;en sert pour les prévisions et le plan d&apos;achats.</p>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-muted">Solde de départ</span>
        <MoneyInput value={f.openingBalance} onChange={(v) => setF({ ...f, openingBalance: v })} />
      </label>
      <p className="text-xs text-muted">
        L&apos;argent que tu avais avant ta première opération dans Fina. Il est ajouté au report de chaque mois.
      </p>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-muted">Début du mois budgétaire</span>
        <select
          className="field"
          value={f.monthStartDay}
          onChange={(e) => setF({ ...f, monthStartDay: Number(e.target.value) })}
        >
          {Array.from({ length: MAX_START_DAY }, (_, i) => i + 1).map((d) => (
            <option key={d} value={d}>
              {d === 1 ? "Le 1er (mois civil)" : `Le ${d} du mois`}
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs text-muted">
        {f.monthStartDay === 1
          ? "Chaque mois va du 1er au dernier jour."
          : `Mets ton jour de paie : ${f.monthStartDay > 15 ? `« janvier » ira du ${f.monthStartDay} décembre au ${f.monthStartDay - 1} janvier` : `« janvier » ira du ${f.monthStartDay} janvier au ${f.monthStartDay - 1} février`}.`}
      </p>
      <button className="btn btn-primary" disabled={busy} onClick={save}>
        <Check size={18} /> Enregistrer
      </button>
    </section>
  );
}

const COLORS = ["#16a34a", "#2563eb", "#7c3aed", "#0891b2", "#0d9488", "#dc2626", "#db2777", "#4f46e5", "#ea580c", "#ca8a04", "#9333ea", "#64748b"];

function CategorySheet({ cat, defaultKind, onClose }: { cat: Category | "new" | null; defaultKind: "expense" | "income"; onClose: () => void }) {
  const c = cat && cat !== "new" ? cat : null;
  return (
    <Sheet open={cat !== null} onClose={onClose} title={c ? "Modifier la catégorie" : "Nouvelle catégorie"}>
      {cat !== null && <CategoryForm key={c?.id ?? "new"} c={c} defaultKind={defaultKind} onClose={onClose} />}
    </Sheet>
  );
}

function CategoryForm({ c, defaultKind, onClose }: { c: Category | null; defaultKind: "expense" | "income"; onClose: () => void }) {
  const { toast } = useShell();
  const [f, setF] = useState({
    name: c?.name ?? "",
    icon: c?.icon ?? "📦",
    color: c?.color ?? COLORS[0],
    kind: c?.kind ?? defaultKind,
    monthlyBudget: (c?.monthlyBudget ?? "") as number | "",
  });
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    if (!f.name.trim()) return setErr("Donne un nom à la catégorie.");
    try {
      const payload = { ...f, monthlyBudget: f.monthlyBudget === "" ? null : f.monthlyBudget };
      if (c) await api(`/api/categories/${c.id}`, { method: "PATCH", json: payload });
      else await api("/api/categories", { method: "POST", json: payload });
      notifyChanged();
      toast(c ? "Catégorie modifiée" : "Catégorie ajoutée");
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
    }
  }
  async function toggleArchive() {
    if (!c) return;
    if (!c.archived && !confirm(`Retirer « ${c.name} » ? Elle sera archivée si des opérations l'utilisent, sinon supprimée.`)) return;
    setErr(null);
    try {
      if (c.archived) {
        await api(`/api/categories/${c.id}`, { method: "PATCH", json: { archived: false } });
        toast("Catégorie réactivée");
      } else {
        const res = await api<{ archived?: boolean }>(`/api/categories/${c.id}`, { method: "DELETE" });
        toast(res.archived ? "Catégorie archivée" : "Catégorie supprimée");
      }
      notifyChanged();
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-3">
        <label className="block w-20">
          <span className="mb-1 block text-sm font-semibold text-muted">Icône</span>
          <input className="field text-center text-xl" maxLength={4} value={f.icon} onChange={(e) => setF({ ...f, icon: e.target.value })} />
        </label>
        <label className="block flex-1">
          <span className="mb-1 block text-sm font-semibold text-muted">Nom</span>
          <input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </label>
      </div>
      <div>
        <span className="mb-1 block text-sm font-semibold text-muted">Couleur</span>
        <div className="flex flex-wrap gap-2">
          {COLORS.map((col) => (
            <button
              key={col}
              aria-label={col}
              onClick={() => setF({ ...f, color: col })}
              className={`h-8 w-8 rounded-full ${f.color === col ? "ring-2 ring-ink ring-offset-2 ring-offset-paper" : ""}`}
              style={{ background: col }}
            />
          ))}
        </div>
      </div>
      {!c && (
        <Segmented
          value={f.kind}
          onChange={(kind) => setF({ ...f, kind })}
          options={[
            { value: "expense", label: "Dépense" },
            { value: "income", label: "Revenu" },
          ]}
        />
      )}
      {f.kind === "expense" && (
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-muted">Budget mensuel (vide = aucun)</span>
          <MoneyInput value={f.monthlyBudget} onChange={(v) => setF({ ...f, monthlyBudget: v })} />
        </label>
      )}
      {err && <ErrorNote>{err}</ErrorNote>}
      <div className="flex gap-3">
        {c && (
          <button className="btn btn-ghost text-sm" onClick={toggleArchive}>
            {c.archived ? <RotateCcw size={16} /> : <Archive size={16} />} {c.archived ? "Réactiver" : "Retirer"}
          </button>
        )}
        <button className="btn btn-primary flex-1" onClick={save}>
          <Check size={18} /> Enregistrer
        </button>
      </div>
    </div>
  );
}
