"use client";
import { useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import type { Category, Transaction } from "@/db/schema";
import { useApi, useBudgetMonth } from "@/lib/client";
import { dayLabel, fcfa, MAX_TRANSACTIONS, monthRange } from "@/lib/format";
import { MonthPicker } from "@/components/month-picker";
import { TxRow } from "@/components/tx-row";
import { Empty, ErrorNote, Segmented } from "@/components/ui";
import { useShell } from "@/components/app-shell";

export default function OperationsPage() {
  const { month, setMonth, startDay, current } = useBudgetMonth();
  const [type, setType] = useState<"all" | "expense" | "income">("all");
  const [categoryId, setCategoryId] = useState("");
  const [q, setQ] = useState("");
  const { openAdd } = useShell();

  const { from, to } = monthRange(month ?? current, startDay);
  const params = new URLSearchParams({ from, to, limit: String(MAX_TRANSACTIONS) });
  if (type !== "all") params.set("type", type);
  if (categoryId) params.set("categoryId", categoryId);
  const { data: txs, error, loading } = useApi<Transaction[]>(month ? `/api/transactions?${params}` : null);
  const { data: cats } = useApi<Category[]>("/api/categories?all=1");

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle || !txs) return txs ?? [];
    return txs.filter((t) => {
      const c = cats?.find((x) => x.id === t.categoryId);
      return [t.note, c?.name, t.paymentMethod, String(t.amount)].some((v) => v?.toLowerCase().includes(needle));
    });
  }, [txs, q, cats]);

  const groups = useMemo(() => {
    const m = new Map<string, Transaction[]>();
    for (const t of filtered) m.set(t.date, [...(m.get(t.date) ?? []), t]);
    return [...m.entries()];
  }, [filtered]);

  const totalExpense = filtered.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
  const totalIncome = filtered.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-extrabold">Opérations</h1>
        {month && <MonthPicker value={month} onChange={setMonth} current={current} startDay={startDay} />}
      </header>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={type}
            onChange={setType}
            options={[
              { value: "all", label: "Tout" },
              { value: "expense", label: "Dépenses" },
              { value: "income", label: "Revenus" },
            ]}
          />
          <select className="field !w-auto !rounded-full !py-2 text-sm" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Toutes catégories</option>
            {cats?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {c.name}
              </option>
            ))}
          </select>
        </div>
        <label className="field flex items-center gap-2">
          <Search size={18} className="text-muted" />
          <input className="w-full bg-transparent outline-none" placeholder="Rechercher une note, un montant…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>

      <div className="flex gap-6 text-sm">
        <p>
          <span className="text-muted">Dépenses </span>
          <strong className="num">{fcfa(totalExpense)}</strong>
        </p>
        <p>
          <span className="text-muted">Revenus </span>
          <strong className="num text-forest">{fcfa(totalIncome)}</strong>
        </p>
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}
      {txs && txs.length >= MAX_TRANSACTIONS && (
        <ErrorNote>
          Seules les {MAX_TRANSACTIONS} opérations les plus récentes de la période sont affichées : les totaux ci-dessus sont incomplets. Filtre par
          type ou par catégorie pour voir le reste.
        </ErrorNote>
      )}
      {!loading && groups.length === 0 && (
        <Empty icon="🧾" title="Rien à afficher">
          {q || categoryId || type !== "all" ? "Aucune opération ne correspond à ces filtres." : "Ajoute une dépense avec le bouton +."}
          {!q && !categoryId && type === "all" && (
            <div>
              <button className="btn btn-primary mt-4" onClick={() => openAdd()}>
                Ajouter une opération
              </button>
            </div>
          )}
        </Empty>
      )}

      {groups.map(([date, list]) => {
        const dayExp = list.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
        return (
          <section key={date}>
            <div className="mb-1.5 flex items-baseline justify-between px-1">
              <h2 className="text-sm font-semibold text-muted first-letter:uppercase">{dayLabel(date)}</h2>
              {dayExp > 0 && <span className="num text-xs text-muted">−{fcfa(dayExp)}</span>}
            </div>
            <ul className="divide-y divide-line overflow-hidden rounded-3xl bg-surface">
              {list.map((t) => (
                <TxRow key={t.id} t={t} cat={cats?.find((c) => c.id === t.categoryId)} />
              ))}
            </ul>
          </section>
        );
      })}

      <a href="/api/export?format=csv" className="btn btn-ghost w-full text-sm">
        <Download size={16} /> Exporter toutes les opérations (CSV)
      </a>
    </div>
  );
}
