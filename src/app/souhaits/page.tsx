"use client";
import Link from "next/link";
import { useState } from "react";
import { Check, ExternalLink, Loader2, Pencil, PiggyBank, Plus, Sparkles, Trash2 } from "lucide-react";
import type { Category, Wish } from "@/db/schema";
import { api, notifyChanged, useApi } from "@/lib/client";
import { PAYMENT_METHODS, PRIORITIES, WISH_STATUS, fcfa, todayISO } from "@/lib/format";
import { Bar, Empty, ErrorNote, MoneyInput, Segmented, Sheet } from "@/components/ui";
import { useShell } from "@/components/app-shell";

type Tab = "actifs" | "achete" | "abandonne";

export default function WishesPage() {
  const { data: wishes, error } = useApi<Wish[]>("/api/wishes");
  const { data: cats } = useApi<Category[]>("/api/categories");
  const [tab, setTab] = useState<Tab>("actifs");
  const [editing, setEditing] = useState<Wish | "new" | null>(null);
  const [saving, setSaving] = useState<Wish | null>(null);
  const [buying, setBuying] = useState<Wish | null>(null);

  const list = (wishes ?? []).filter((w) => (tab === "actifs" ? w.status === "envie" || w.status === "epargne" : w.status === tab));
  const active = (wishes ?? []).filter((w) => w.status === "envie" || w.status === "epargne");
  const totalLeft = active.reduce((s, w) => s + Math.max(0, w.estimatedPrice - w.savedAmount), 0);
  const totalSaved = active.reduce((s, w) => s + w.savedAmount, 0);

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-extrabold">Souhaits d&apos;achat</h1>
        <button className="btn btn-primary !py-2" onClick={() => setEditing("new")}>
          <Plus size={18} /> Ajouter
        </button>
      </header>

      {active.length > 0 && (
        <section className="grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-surface p-4">
            <p className="text-xs text-muted">Reste à épargner</p>
            <p className="num mt-1 text-xl font-bold">{fcfa(totalLeft)}</p>
          </div>
          <div className="rounded-2xl bg-surface p-4">
            <p className="text-xs text-muted">Déjà mis de côté</p>
            <p className="num mt-1 text-xl font-bold text-forest">{fcfa(totalSaved)}</p>
          </div>
        </section>
      )}

      {active.length > 0 && (
        <Link href="/assistant#souhaits" className="flex items-center gap-2 text-sm font-semibold text-lagoon">
          <Sparkles size={16} /> Quel ordre d&apos;achat et combien épargner par mois ? Demander à Fina
        </Link>
      )}

      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: "actifs", label: "En cours" },
          { value: "achete", label: "Achetés" },
          { value: "abandonne", label: "Abandonnés" },
        ]}
      />

      {error && <ErrorNote>{error}</ErrorNote>}
      {wishes && list.length === 0 && (
        <Empty icon="🎁" title={tab === "actifs" ? "Aucun souhait pour l'instant" : "Rien ici"}>
          {tab === "actifs" && "Note ce que tu aimerais acheter : Fina t'aidera à planifier l'épargne."}
        </Empty>
      )}

      <ul className="grid items-start gap-3 lg:grid-cols-2">
        {list.map((w) => {
          const pct = w.estimatedPrice ? Math.round((w.savedAmount / w.estimatedPrice) * 100) : 0;
          const cat = cats?.find((c) => c.id === w.categoryId);
          const pr = PRIORITIES[w.priority];
          const isActive = w.status === "envie" || w.status === "epargne";
          return (
            <li key={w.id} className="rounded-3xl bg-surface p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-heading text-lg font-bold leading-tight">
                    {cat && <span className="mr-1.5">{cat.icon}</span>}
                    {w.name}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                    <span className={`rounded-full px-2 py-0.5 font-semibold ${pr.className}`}>Priorité {pr.label.toLowerCase()}</span>
                    {!isActive && <span className="rounded-full bg-line/60 px-2 py-0.5">{WISH_STATUS[w.status]}</span>}
                    {w.targetDate && (
                      <span className="text-muted">
                        pour le {new Date(w.targetDate + "T12:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}
                      </span>
                    )}
                    {w.url && (
                      <a href={w.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-lagoon">
                        lien <ExternalLink size={11} />
                      </a>
                    )}
                  </p>
                </div>
                <p className="num shrink-0 text-lg font-bold">{fcfa(w.estimatedPrice)}</p>
              </div>
              {w.note && <p className="mt-2 text-sm text-muted">{w.note}</p>}
              {isActive && (
                <>
                  <div className="mt-3">
                    <Bar value={w.savedAmount} max={w.estimatedPrice} color="var(--lagoon)" />
                    <p className="mt-1 text-xs text-muted">
                      <span className="num">{fcfa(w.savedAmount)}</span> épargnés · {pct} %
                    </p>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button className="btn btn-ghost !px-3 !py-1.5 text-sm" onClick={() => setSaving(w)}>
                      <PiggyBank size={16} /> Épargner
                    </button>
                    <button className="btn btn-ghost !px-3 !py-1.5 text-sm" onClick={() => setBuying(w)}>
                      <Check size={16} /> Acheté
                    </button>
                    <button className="btn btn-ghost ml-auto !px-3 !py-1.5" aria-label="Modifier" onClick={() => setEditing(w)}>
                      <Pencil size={16} />
                    </button>
                  </div>
                </>
              )}
              {!isActive && (
                <div className="mt-3 flex justify-end">
                  <button className="btn btn-ghost !px-3 !py-1.5 text-sm" onClick={() => setEditing(w)}>
                    <Pencil size={16} /> Modifier
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <WishForm wish={editing} cats={cats ?? []} onClose={() => setEditing(null)} />
      <SaveMoney wish={saving} onClose={() => setSaving(null)} />
      <Purchase wish={buying} cats={cats ?? []} onClose={() => setBuying(null)} />
    </div>
  );
}

function WishForm({ wish, cats, onClose }: { wish: Wish | "new" | null; cats: Category[]; onClose: () => void }) {
  const open = wish !== null;
  const w = wish && wish !== "new" ? wish : null;
  return (
    <Sheet open={open} onClose={onClose} title={w ? "Modifier le souhait" : "Nouveau souhait"}>
      {open && <WishFormBody key={w?.id ?? "new"} w={w} cats={cats} onClose={onClose} />}
    </Sheet>
  );
}

function WishFormBody({ w, cats, onClose }: { w: Wish | null; cats: Category[]; onClose: () => void }) {
  const { toast } = useShell();
  const [f, setF] = useState({
    name: w?.name ?? "",
    estimatedPrice: (w?.estimatedPrice ?? "") as number | "",
    savedAmount: (w?.savedAmount ?? 0) as number | "",
    priority: w?.priority ?? 2,
    targetDate: w?.targetDate ?? "",
    categoryId: w?.categoryId ?? null,
    url: w?.url ?? "",
    note: w?.note ?? "",
    status: w?.status ?? "envie",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    if (!f.name.trim() || !f.estimatedPrice) return setErr("Indique au moins un nom et un prix.");
    setBusy(true);
    try {
      const payload = { ...f, savedAmount: f.savedAmount || 0, targetDate: f.targetDate || null, url: f.url || null, note: f.note || null };
      if (w) await api(`/api/wishes/${w.id}`, { method: "PATCH", json: payload });
      else await api("/api/wishes", { method: "POST", json: payload });
      notifyChanged();
      toast(w ? "Souhait modifié" : "Souhait ajouté");
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
      setBusy(false);
    }
  }
  async function remove() {
    if (!w || !confirm(`Supprimer « ${w.name} » ? S'il a un historique d'épargne, il sera seulement passé en « Abandonné ».`)) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await api<{ abandoned?: boolean }>(`/api/wishes/${w.id}`, { method: "DELETE" });
      notifyChanged();
      toast(res.abandoned ? "Souhait passé en « Abandonné »" : "Souhait supprimé");
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-muted">Quoi ?</span>
        <input className="field" autoFocus placeholder="Ex. Réfrigérateur, ordinateur portable…" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-muted">Prix estimé</span>
          <MoneyInput value={f.estimatedPrice} onChange={(v) => setF({ ...f, estimatedPrice: v })} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-muted">Déjà épargné</span>
          <MoneyInput value={f.savedAmount} onChange={(v) => setF({ ...f, savedAmount: v })} />
        </label>
      </div>
      <div>
        <span className="mb-1 block text-sm font-semibold text-muted">Priorité</span>
        <Segmented
          value={String(f.priority)}
          onChange={(v) => setF({ ...f, priority: Number(v) })}
          options={[
            { value: "1", label: "Haute" },
            { value: "2", label: "Moyenne" },
            { value: "3", label: "Basse" },
          ]}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-muted">Pour quand ?</span>
          <input type="date" className="field" value={f.targetDate} onChange={(e) => setF({ ...f, targetDate: e.target.value })} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-muted">Catégorie</span>
          <select className="field" value={f.categoryId ?? ""} onChange={(e) => setF({ ...f, categoryId: e.target.value ? Number(e.target.value) : null })}>
            <option value="">—</option>
            {cats
              .filter((c) => c.kind === "expense")
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icon} {c.name}
                </option>
              ))}
          </select>
        </label>
      </div>
      {w && (
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-muted">Statut</span>
          <select className="field" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as Wish["status"] })}>
            {Object.entries(WISH_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-muted">Lien (optionnel)</span>
        <input className="field" type="url" placeholder="https://…" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-muted">Pourquoi j&apos;en ai besoin</span>
        <textarea className="field" rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
      </label>
      {err && <ErrorNote>{err}</ErrorNote>}
      <div className="flex gap-3">
        {w && (
          <button className="btn btn-ghost text-danger" onClick={remove} disabled={busy} aria-label="Supprimer">
            <Trash2 size={18} />
          </button>
        )}
        <button className="btn btn-primary flex-1" disabled={busy} onClick={save}>
          {busy ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />} Enregistrer
        </button>
      </div>
    </div>
  );
}

function SaveMoney({ wish, onClose }: { wish: Wish | null; onClose: () => void }) {
  const { toast } = useShell();
  const [amount, setAmount] = useState<number | "">("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function save() {
    if (!wish || !amount) return;
    setBusy(true);
    setErr(null);
    try {
      const savedAmount = wish.savedAmount + amount;
      await api(`/api/wishes/${wish.id}`, { method: "PATCH", json: { savedAmount, status: "epargne" } });
      notifyChanged();
      toast(savedAmount >= wish.estimatedPrice ? "Objectif atteint 🎉" : `${fcfa(amount)} mis de côté`);
      setAmount("");
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet open={!!wish} onClose={onClose} title={`Épargner pour ${wish?.name ?? ""}`}>
      {wish && (
        <div className="space-y-4">
          <p className="text-sm text-muted">
            Reste <strong className="num text-ink">{fcfa(Math.max(0, wish.estimatedPrice - wish.savedAmount))}</strong> à mettre de côté.
          </p>
          <MoneyInput big autoFocus value={amount} onChange={setAmount} />
          {err && <ErrorNote>{err}</ErrorNote>}
          <button className="btn btn-primary w-full" disabled={!amount || busy} onClick={save}>
            <PiggyBank size={18} /> Ajouter à l&apos;épargne
          </button>
        </div>
      )}
    </Sheet>
  );
}

function Purchase({ wish, cats, onClose }: { wish: Wish | null; cats: Category[]; onClose: () => void }) {
  return (
    <Sheet open={!!wish} onClose={onClose} title="Marquer comme acheté">
      {wish && <PurchaseBody key={wish.id} wish={wish} cats={cats} onClose={onClose} />}
    </Sheet>
  );
}

function PurchaseBody({ wish, cats, onClose }: { wish: Wish; cats: Category[]; onClose: () => void }) {
  const { toast } = useShell();
  const [amount, setAmount] = useState<number | "">(wish.estimatedPrice);
  const [date, setDate] = useState(todayISO());
  const [categoryId, setCategoryId] = useState<number | null>(wish.categoryId);
  const [paymentMethod, setPaymentMethod] = useState("");
  const [recordExpense, setRecordExpense] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    if (!amount) return;
    setBusy(true);
    try {
      await api(`/api/wishes/${wish.id}/purchase`, {
        method: "POST",
        json: { amount, date, categoryId, paymentMethod: paymentMethod || null, recordExpense },
      });
      notifyChanged();
      toast("Bravo pour cet achat 🎉");
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <p className="font-semibold">{wish.name}</p>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-muted">Prix payé</span>
        <MoneyInput value={amount} onChange={setAmount} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <input type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date d'achat" />
        <select className="field" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} aria-label="Moyen de paiement">
          <option value="">Payé avec…</option>
          {PAYMENT_METHODS.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </div>
      <select className="field" value={categoryId ?? ""} onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : null)} aria-label="Catégorie">
        <option value="">Catégorie…</option>
        {cats
          .filter((c) => c.kind === "expense")
          .map((c) => (
            <option key={c.id} value={c.id}>
              {c.icon} {c.name}
            </option>
          ))}
      </select>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="h-5 w-5 accent-[var(--forest)]" checked={recordExpense} onChange={(e) => setRecordExpense(e.target.checked)} />
        Enregistrer aussi la dépense dans mes opérations
      </label>
      {err && <ErrorNote>{err}</ErrorNote>}
      <button className="btn btn-primary w-full" disabled={!amount || busy} onClick={save}>
        {busy ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />} Confirmer l&apos;achat
      </button>
    </div>
  );
}
