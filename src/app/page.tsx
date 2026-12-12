"use client";
import { useState } from "react";
import Link from "next/link";
import { Bar as RBar, BarChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { PiggyBank, Settings, Sparkles, TrendingUp } from "lucide-react";
import type { Category } from "@/db/schema";
import type { LeftoverMonth, MonthStats } from "@/lib/data";
import { useApi, useBudgetMonth } from "@/lib/client";
import { amount, CURRENCY_LABEL, fcfa, fcfaShort, monthLabel, todayISO } from "@/lib/format";
import { MonthPicker } from "@/components/month-picker";
import { TxRow } from "@/components/tx-row";
import { Bar, Empty, ErrorNote } from "@/components/ui";
import { useShell } from "@/components/app-shell";

type Settings = { firstName: string; expectedIncome: number; savingsGoal: number };

export default function Dashboard() {
  const { month, setMonth, startDay, current } = useBudgetMonth();
  const { data: s, error } = useApi<MonthStats>(month ? `/api/stats?month=${month}` : null);
  const { data: cats } = useApi<Category[]>("/api/categories?all=1");
  const { data: settings } = useApi<Settings>("/api/settings");
  const { openAdd } = useShell();

  const cat = (id: number | null) => cats?.find((c) => c.id === id);
  const reference = s ? s.totalBudget || settings?.expectedIncome || s.income || 0 : 0;
  const remaining = reference - (s?.expense ?? 0);
  const isCurrent = month === current;

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-heading text-3xl font-extrabold tracking-tight text-forest">
            <span className="md:hidden">fina</span>
            <span className="hidden md:inline">{settings?.firstName ? `Bonjour ${settings.firstName}` : "Tableau de bord"}</span>
          </h1>
          <Link href="/reglages" aria-label="Réglages" className="rounded-full border border-line bg-surface p-2.5 md:hidden">
            <Settings size={18} />
          </Link>
        </div>
        {month && <MonthPicker value={month} onChange={setMonth} current={current} startDay={startDay} />}
      </header>

      {error && <ErrorNote>{error}</ErrorNote>}

      {/* Bloc principal : dépensé + ruban des jours */}
      <section className="rounded-[2rem] bg-forest px-5 pb-5 pt-6 text-paper">
        <p className="text-sm opacity-80">Dépensé en {month ? monthLabel(month).split(" ")[0] : "…"}</p>
        <p className="num mt-1 text-[2.6rem] font-extrabold leading-none">{s ? fcfa(s.expense) : "…"}</p>
        {s && reference > 0 && (
          <p className="mt-2 text-sm opacity-90">
            {remaining >= 0 ? (
              <>
                Il reste <strong className="num">{fcfa(remaining)}</strong> sur {s.totalBudget ? "ton budget" : "tes revenus"}
              </>
            ) : (
              <>
                Dépassement de <strong className="num">{fcfa(-remaining)}</strong> sur {s.totalBudget ? "ton budget" : "tes revenus"}
              </>
            )}
          </p>
        )}
        {s && (s.carryOver !== 0 || s.income > 0) && (
          <p className="mt-1 text-sm opacity-90">
            Disponible <strong className="num">{fcfa(s.available)}</strong>
            {s.carryOver !== 0 && (
              <>
                {" "}· dont report <span className="num">{s.carryOver > 0 ? "+" : ""}{fcfa(s.carryOver)}</span>
              </>
            )}
          </p>
        )}
        {s && s.reservedForWishes > 0 && (
          <p className="mt-1 text-sm opacity-90">
            Réservé aux souhaits <span className="num">{fcfa(s.reservedForWishes)}</span> · libre{" "}
            <strong className="num">{fcfa(s.available - s.reservedForWishes)}</strong>
          </p>
        )}
        {s && <DayRibbon daily={s.daily} />}
      </section>

      {s && (
        <section className="grid grid-cols-3 gap-2">
          <Stat label="Revenus" value={amount(s.income)} unit={CURRENCY_LABEL} tone="forest" />
          <Stat label="Solde" value={amount(s.balance)} unit={CURRENCY_LABEL} tone={s.balance < 0 ? "danger" : "ink"} />
          <Stat
            label={isCurrent ? "Projection" : "Opérations"}
            value={isCurrent ? amount(s.projectedExpense) : String(s.count)}
            unit={isCurrent ? CURRENCY_LABEL : undefined}
            tone={isCurrent && reference && s.projectedExpense > reference ? "danger" : "ink"}
          />
        </section>
      )}

      <Link
        href="/assistant#bilan"
        className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3.5 hover:border-lagoon"
      >
        <span className="grid h-10 w-10 place-items-center rounded-2xl bg-lagoon/15 text-lagoon">
          <Sparkles size={20} />
        </span>
        <span className="flex-1">
          <span className="block font-semibold">Demander le bilan à Fina</span>
          <span className="block text-sm text-muted">Analyse, prévisions et conseils par Gemini</span>
        </span>
      </Link>

      {s && s.count === 0 && (
        <Empty icon="🌱" title="Aucune opération ce mois-ci">
          <button className="btn btn-primary mt-4" onClick={() => openAdd()}>
            Ajouter ma première dépense
          </button>
        </Empty>
      )}

      {/* Grand écran : catégories à gauche, tendance + dernières opérations à droite */}
      <div className="grid items-start gap-6 lg:grid-cols-2">
      {s && s.byCategory.length > 0 && (
        <section>
          <h2 className="mb-3 font-heading text-lg font-bold">Par catégorie</h2>
          <ul className="space-y-3 rounded-3xl bg-surface p-4">
            {s.byCategory.map((b) => (
              <li key={b.categoryId ?? "none"}>
                <div className="mb-1.5 flex items-baseline justify-between gap-2">
                  <span className="truncate font-medium">
                    <span className="mr-1.5">{b.icon}</span>
                    {b.name}
                  </span>
                  <span className="num shrink-0 text-sm">
                    <strong>{fcfa(b.spent)}</strong>
                    {b.budget ? <span className="text-muted"> / {fcfaShort(b.budget)}</span> : null}
                  </span>
                </div>
                <Bar value={b.spent} max={b.budget || s.expense} color={b.color} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="space-y-6">
      {s && s.trend.some((t) => t.expense || t.income) && (
        <section>
          <h2 className="mb-3 flex items-center gap-2 font-heading text-lg font-bold">
            <TrendingUp size={18} /> 6 derniers mois
          </h2>
          <div className="h-48 rounded-3xl bg-surface p-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={s.trend.map((t) => ({ ...t, label: monthLabel(t.month, true) }))} barGap={2}>
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--muted)" }} />
                <Tooltip
                  cursor={{ fill: "var(--line)", opacity: 0.4 }}
                  formatter={(v, n) => [fcfa(Number(v)), n === "expense" ? "Dépenses" : "Revenus"]}
                  contentStyle={{ borderRadius: 12, border: "1px solid var(--line)", background: "var(--surface)", color: "var(--ink)" }}
                />
                <RBar dataKey="income" fill="var(--lagoon)" radius={[6, 6, 0, 0]} />
                <RBar dataKey="expense" fill="var(--forest)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 flex gap-4 text-xs text-muted">
            <span className="flex items-center gap-1.5">
              <i className="h-2.5 w-2.5 rounded-sm bg-forest" /> Dépenses
            </span>
            <span className="flex items-center gap-1.5">
              <i className="h-2.5 w-2.5 rounded-sm bg-lagoon" /> Revenus
            </span>
          </p>
        </section>
      )}

      <LeftoverHistory />

      {s && s.recent.length > 0 && (
        <section>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-heading text-lg font-bold">Dernières opérations</h2>
            <Link href="/operations" className="text-sm font-semibold text-lagoon">
              Tout voir
            </Link>
          </div>
          <ul className="divide-y divide-line overflow-hidden rounded-3xl bg-surface">
            {s.recent.map((t) => (
              <TxRow key={t.id} t={t} cat={cat(t.categoryId)} />
            ))}
          </ul>
        </section>
      )}
      </div>
      </div>
    </div>
  );
}

const HISTORY_PREVIEW = 6;

/** Reste en fin de mois (revenus - dépenses) de chaque période, avec le cumul depuis le début. */
function LeftoverHistory() {
  const { data: history, error } = useApi<LeftoverMonth[]>("/api/history");
  const [showAll, setShowAll] = useState(false);
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!history || history.length === 0) return null;
  const shown = showAll ? history : history.slice(0, HISTORY_PREVIEW);

  return (
    <section>
      <h2 className="mb-3 flex items-center gap-2 font-heading text-lg font-bold">
        <PiggyBank size={18} /> Reste en fin de mois
      </h2>
      <ul className="divide-y divide-line overflow-hidden rounded-3xl bg-surface">
        {shown.map((h) => (
          <li key={h.month} className="flex items-baseline justify-between gap-3 px-4 py-3">
            <span className="min-w-0">
              <span className="block font-medium capitalize">{monthLabel(h.month)}</span>
              <span className="block text-xs text-muted">
                {h.inProgress ? "En cours · " : ""}disponible <span className="num">{fcfa(h.cumulative)}</span>
                {h.saved !== 0 && (
                  <>
                    {" "}· épargné <span className="num">{h.saved > 0 ? "+" : ""}{fcfa(h.saved)}</span>
                  </>
                )}
              </span>
            </span>
            <strong className={`num shrink-0 ${h.leftover < 0 ? "text-danger" : "text-forest"}`}>
              {h.leftover > 0 ? "+" : ""}
              {fcfa(h.leftover)}
            </strong>
          </li>
        ))}
      </ul>
      {history.length > HISTORY_PREVIEW && (
        <button className="mt-2 text-sm font-semibold text-lagoon" onClick={() => setShowAll((v) => !v)}>
          {showAll ? "Réduire" : `Tout afficher (${history.length} mois)`}
        </button>
      )}
    </section>
  );
}

function Stat({
  label,
  value,
  unit,
  tone,
}: {
  label: string;
  value: string;
  unit?: string;
  tone: "forest" | "danger" | "ink";
}) {
  const color = tone === "forest" ? "text-forest" : tone === "danger" ? "text-danger" : "";
  // Trois cartes côte à côte sur mobile : la taille du montant suit la largeur de la carte (cqi)
  // pour qu'un montant à 8 chiffres tienne, et l'unité passe sur sa propre ligne.
  return (
    <div className="@container min-w-0 rounded-2xl bg-surface px-3 py-3">
      <p className="text-xs leading-tight text-muted">{label}</p>
      <p className={`num mt-1 whitespace-nowrap text-[min(1rem,16cqi)] font-bold leading-tight ${color}`}>{value}</p>
      {unit && <p className="text-[11px] leading-tight text-muted">{unit}</p>}
    </div>
  );
}

/** Ruban du mois : une colonne par jour, hauteur proportionnelle à la dépense. */
function DayRibbon({ daily }: { daily: MonthStats["daily"] }) {
  const max = Math.max(...daily.map((d) => d.expense), 1);
  const today = todayISO();
  return (
    <div className="mt-5" aria-label="Dépenses jour par jour">
      <div className="flex h-14 items-end gap-[3px]">
        {daily.map((d) => {
          const future = d.date > today;
          const h = d.expense ? Math.max(10, (d.expense / max) * 100) : 4;
          return (
            <div
              key={d.date}
              title={`${d.day} : ${fcfa(d.expense)}`}
              className={`flex-1 rounded-[3px] ${d.date === today ? "bg-amber" : future ? "bg-paper/15" : "bg-paper/70"}`}
              style={{ height: `${future ? 4 : h}%` }}
            />
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] opacity-70">
        {/* Numéros de jour réels : la période peut commencer le 25 et finir le 24 */}
        <span>{daily[0]?.day}</span>
        <span>{daily[Math.floor(daily.length / 2)]?.day}</span>
        <span>{daily[daily.length - 1]?.day}</span>
      </div>
    </div>
  );
}
