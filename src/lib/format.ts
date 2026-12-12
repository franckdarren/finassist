// Utilitaires partagés client/serveur.

export const CURRENCY = process.env.NEXT_PUBLIC_CURRENCY || "XAF";

const moneyFmt = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

export const CURRENCY_LABEL = CURRENCY === "XAF" ? "FCFA" : CURRENCY;

/** Nombre maximal d'opérations renvoyées par GET /api/transactions. */
export const MAX_TRANSACTIONS = 2000;

/** 125000 -> "125 000 FCFA" */
export function fcfa(n: number | null | undefined): string {
  return `${amount(n)} ${CURRENCY_LABEL}`;
}

/** 125000 -> "125 000" (sans unité, quand l'unité est affichée à part) */
export function amount(n: number | null | undefined): string {
  const v = Math.round(Number(n ?? 0));
  return moneyFmt.format(v).replace(/ | /g, " ");
}

/** Version courte pour les graphiques : 1,2 M / 350 k */
export function fcfaShort(n: number): string {
  const a = Math.abs(n);
  if (a >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(".", ",").replace(",0", "")} M`;
  if (a >= 1_000) return `${Math.round(n / 1_000)} k`;
  return String(Math.round(n));
}

/** Date locale (fuseau de l'appareil) au format YYYY-MM-DD */
export function todayISO(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  // Fuseau : NEXT_PUBLIC_TIMEZONE (ex. Africa/Libreville) sinon celui de l'appareil/serveur
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: process.env.NEXT_PUBLIC_TIMEZONE || undefined,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/*
 * Période budgétaire : un « mois » peut commencer un autre jour que le 1er (jour de paie).
 * startDay ∈ [1, 28]. La période porte le nom du mois qui contient la majorité de ses jours :
 *  - startDay ≤ 15 : le mois où elle commence (5 → « décembre » = 5 déc. → 4 janv.) ;
 *  - startDay > 15 : le mois où elle finit (25 → « janvier » = 25 déc. → 24 janv.).
 * startDay = 1 redonne le mois civil.
 */
export const MAX_START_DAY = 28;

const pad2 = (n: number) => String(n).padStart(2, "0");
const isoToUTC = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
const utcToIso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Nombre de jours de `from` à `to` inclus (dates AAAA-MM-JJ). */
export function daysBetween(from: string, to: string): number {
  return Math.round((isoToUTC(to) - isoToUTC(from)) / 86_400_000) + 1;
}

/** Date AAAA-MM-JJ décalée de `delta` jours. */
export function addDays(iso: string, delta: number): string {
  return utcToIso(isoToUTC(iso) + delta * 86_400_000);
}

/** Période (AAAA-MM) qui contient la date donnée. */
export function periodOf(iso: string, startDay = 1): string {
  const ym = iso.slice(0, 7);
  const anchor = Number(iso.slice(8, 10)) >= startDay ? ym : shiftMonth(ym, -1);
  return startDay > 15 ? shiftMonth(anchor, 1) : anchor;
}

export function currentMonth(startDay = 1): string {
  return periodOf(todayISO(), startDay);
}

/** "2027-01" (startDay 25) -> { from: "2026-12-25", to: "2027-01-24", days: 31 } ; startDay 1 = mois civil. */
export function monthRange(month: string, startDay = 1) {
  const anchor = startDay > 15 ? shiftMonth(month, -1) : month;
  const from = `${anchor}-${pad2(startDay)}`;
  const to = addDays(`${shiftMonth(anchor, 1)}-${pad2(startDay)}`, -1);
  return { from, to, days: daysBetween(from, to) };
}

/** « 25 déc. → 24 janv. » */
export function rangeLabel(from: string, to: string): string {
  const f = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS_SHORT[Number(iso.slice(5, 7)) - 1]}`;
  return `${f(from)} → ${f(to)}`;
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const MONTHS_SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

export function monthLabel(month: string, short = false): string {
  const [y, m] = month.split("-").map(Number);
  return short ? `${MONTHS_SHORT[m - 1]} ${String(y).slice(2)}` : `${MONTHS[m - 1]} ${y}`;
}

export function dayLabel(iso: string): string {
  const today = todayISO();
  const d = new Date(iso + "T12:00:00");
  if (iso === today) return "Aujourd'hui";
  if (iso === todayISO(-1)) return "Hier";
  return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}

export const PAYMENT_METHODS = ["Espèces", "Airtel Money", "Moov Money", "Carte bancaire", "Virement", "Autre"] as const;

export const PRIORITIES: Record<number, { label: string; className: string }> = {
  1: { label: "Haute", className: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" },
  2: { label: "Moyenne", className: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
  3: { label: "Basse", className: "bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300" },
};

export const WISH_STATUS: Record<string, string> = {
  envie: "Envie",
  epargne: "En épargne",
  achete: "Acheté",
  abandonne: "Abandonné",
};
