"use client";
import { useState } from "react";
import { Sparkles, Trash2, Check, Loader2 } from "lucide-react";
import type { Category, Transaction } from "@/db/schema";
import { api, notifyChanged, useApi } from "@/lib/client";
import { PAYMENT_METHODS, fcfa, todayISO } from "@/lib/format";
import { MoneyInput, Segmented, Sheet, ErrorNote } from "./ui";

type Draft = {
  type: "expense" | "income";
  amount: number | "";
  categoryId: number | null;
  date: string;
  note: string;
  paymentMethod: string | null;
};

export function TransactionSheet({
  open,
  edit,
  defaultType,
  onClose,
  onSaved,
}: {
  open: boolean;
  edit?: Transaction;
  defaultType?: "expense" | "income";
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [mode, setMode] = useState<"form" | "ai">("form");
  return (
    <Sheet open={open} onClose={onClose} title={edit ? "Modifier l'opération" : "Nouvelle opération"}>
      {!edit && (
        <div className="mb-5">
          <Segmented
            value={mode}
            onChange={setMode}
            options={[
              { value: "form", label: "Formulaire" },
              { value: "ai", label: "✨ Saisie rapide" },
            ]}
          />
        </div>
      )}
      {open && (mode === "form" || edit) ? (
        <TxForm key={edit?.id ?? "new"} edit={edit} defaultType={defaultType} onClose={onClose} onSaved={onSaved} />
      ) : open ? (
        <QuickAdd onClose={onClose} onSaved={onSaved} />
      ) : null}
    </Sheet>
  );
}

function TxForm({
  edit,
  defaultType,
  onClose,
  onSaved,
}: {
  edit?: Transaction;
  defaultType?: "expense" | "income";
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const { data: cats } = useApi<Category[]>("/api/categories");
  const [d, setD] = useState<Draft>(() => ({
    type: edit?.type ?? defaultType ?? "expense",
    amount: edit?.amount ?? "",
    categoryId: edit?.categoryId ?? null,
    date: edit?.date ?? todayISO(),
    note: edit?.note ?? "",
    paymentMethod: edit?.paymentMethod ?? null,
  }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const list = (cats ?? []).filter((c) => c.kind === d.type);

  async function save() {
    if (!d.amount) return setErr("Indique un montant.");
    setBusy(true);
    setErr(null);
    try {
      const payload = { ...d, note: d.note || null };
      if (edit) await api(`/api/transactions/${edit.id}`, { method: "PATCH", json: payload });
      else await api("/api/transactions", { method: "POST", json: payload });
      notifyChanged();
      onSaved(edit ? "Opération modifiée" : d.type === "expense" ? "Dépense enregistrée" : "Revenu enregistré");
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!edit || !confirm("Supprimer cette opération ?")) return;
    setBusy(true);
    try {
      const res = await api<{ wishReactivated?: boolean }>(`/api/transactions/${edit.id}`, { method: "DELETE" });
      notifyChanged();
      onSaved(res.wishReactivated ? "Opération supprimée, souhait remis en cours" : "Opération supprimée");
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <Segmented
        value={d.type}
        onChange={(type) => setD({ ...d, type, categoryId: null })}
        options={[
          { value: "expense", label: "Dépense" },
          { value: "income", label: "Revenu" },
        ]}
      />
      <MoneyInput big autoFocus={!edit} value={d.amount} onChange={(amount) => setD({ ...d, amount })} />

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-muted">Catégorie</legend>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {list.map((c) => (
            <button
              key={c.id}
              onClick={() => setD({ ...d, categoryId: c.id })}
              className={`flex flex-col items-center gap-1 rounded-2xl border px-1 py-2.5 text-xs font-medium leading-tight transition ${
                d.categoryId === c.id ? "border-transparent text-white" : "border-line bg-surface"
              }`}
              style={d.categoryId === c.id ? { background: c.color } : undefined}
            >
              <span className="text-xl">{c.icon}</span>
              <span className="line-clamp-2 text-center">{c.name}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-muted">Date</span>
          <input type="date" className="field" value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-muted">Payé avec</span>
          <select className="field" value={d.paymentMethod ?? ""} onChange={(e) => setD({ ...d, paymentMethod: e.target.value || null })}>
            <option value="">—</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-muted">Note</span>
        <input className="field" placeholder="Ex. courses Mbolo, taxi Owendo…" value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} />
      </label>

      {err && <ErrorNote>{err}</ErrorNote>}

      <div className="flex gap-3">
        {edit && (
          <button onClick={remove} disabled={busy} className="btn btn-ghost text-danger" aria-label="Supprimer">
            <Trash2 size={18} />
          </button>
        )}
        <button onClick={save} disabled={busy} className="btn btn-primary flex-1">
          {busy ? <Loader2 className="animate-spin" size={18} /> : <Check size={18} />}
          {edit ? "Enregistrer les modifications" : "Enregistrer"}
        </button>
      </div>
    </div>
  );
}

type Parsed = { type: "expense" | "income"; amount: number; categoryId: number | null; date: string; note: string | null; paymentMethod: string | null; keep: boolean };

function QuickAdd({ onClose, onSaved }: { onClose: () => void; onSaved: (msg: string) => void }) {
  const { data: cats } = useApi<Category[]>("/api/categories");
  const [text, setText] = useState("");
  const [items, setItems] = useState<Parsed[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function analyse() {
    setBusy(true);
    setErr(null);
    try {
      const res = await api<{ items: Omit<Parsed, "keep">[] }>("/api/ai/parse", { method: "POST", json: { text } });
      if (!res.items.length) setErr("Aucune opération reconnue. Précise un montant, ex. « taxi 2000 ».");
      setItems(res.items.map((i) => ({ ...i, keep: true })));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  async function saveAll() {
    const keep = (items ?? []).filter((i) => i.keep);
    if (!keep.length) return;
    setBusy(true);
    try {
      await api("/api/transactions", { method: "POST", json: keep.map((i) => ({ type: i.type, amount: i.amount, categoryId: i.categoryId, date: i.date, note: i.note, paymentMethod: i.paymentMethod })) });
      notifyChanged();
      onSaved(`${keep.length} opération${keep.length > 1 ? "s" : ""} enregistrée${keep.length > 1 ? "s" : ""}`);
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
      setBusy(false);
    }
  }

  const cat = (id: number | null) => cats?.find((c) => c.id === id);

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">Écris comme tu parles, Fina s&apos;occupe des catégories.</p>
      <textarea
        className="field min-h-24"
        autoFocus
        placeholder="taxi 2 000, pain et lait 1 500 hier, crédit Airtel 5k, salaire 450 000"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setErr(null);
        }}
      />
      {!items && (
        <button onClick={analyse} disabled={busy || text.trim().length < 2} className="btn btn-primary w-full">
          {busy ? <Loader2 className="animate-spin" size={18} /> : <Sparkles size={18} />} Analyser
        </button>
      )}
      {err && <ErrorNote>{err}</ErrorNote>}

      {items && items.length > 0 && (
        <>
          <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
            {items.map((it, i) => {
              const c = cat(it.categoryId);
              return (
                <li key={i} className="flex items-center gap-3 px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={it.keep}
                    onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, keep: e.target.checked } : x)))}
                    className="h-5 w-5 accent-[var(--forest)]"
                    aria-label="Garder cette opération"
                  />
                  <span className="text-xl">{c?.icon ?? "❔"}</span>
                  <div className="min-w-0 flex-1">
                    <select
                      className="w-full truncate bg-transparent text-sm font-semibold outline-none"
                      value={it.categoryId ?? ""}
                      onChange={(e) =>
                        setItems(items.map((x, j) => (j === i ? { ...x, categoryId: e.target.value ? Number(e.target.value) : null } : x)))
                      }
                    >
                      <option value="">Sans catégorie</option>
                      {(cats ?? [])
                        .filter((c) => c.kind === it.type)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </select>
                    <p className="truncate text-xs text-muted">
                      {it.note} · {new Date(it.date + "T12:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}
                    </p>
                  </div>
                  <span className={`num font-bold ${it.type === "income" ? "text-forest" : ""}`}>
                    {it.type === "income" ? "+" : "−"}
                    {fcfa(it.amount)}
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="flex gap-3">
            <button onClick={() => setItems(null)} className="btn btn-ghost">
              Corriger
            </button>
            <button onClick={saveAll} disabled={busy || !items.some((i) => i.keep)} className="btn btn-primary flex-1">
              {busy ? <Loader2 className="animate-spin" size={18} /> : <Check size={18} />}
              Enregistrer {items.filter((i) => i.keep).length}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
