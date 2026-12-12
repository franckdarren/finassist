// Utilitaires partagés client/serveur.

export const CURRENCY = process.env.NEXT_PUBLIC_CURRENCY || "XAF";

const moneyFmt = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/** 125000 -> "125 000 FCFA" */
export function fcfa(n: number | null | undefined): string {
  const v = Math.round(Number(n ?? 0));
  const label = CURRENCY === "XAF" ? "FCFA" : CURRENCY;
  return `${moneyFmt.format(v).replace(/ | /g, " ")} ${label}`;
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

export function currentMonth(): string {
  return todayISO().slice(0, 7);
}

/** "2026-12" -> { from: "2026-12-01", to: "2026-12-31", days: 31 } */
export function monthRange(month: string) {
  const [y, m] = month.split("-").map(Number);
  const days = new Date(y, m, 0).getDate();
  return { from: `${month}-01`, to: `${month}-${String(days).padStart(2, "0")}`, days };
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
