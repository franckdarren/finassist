import "server-only";
import { and, asc, desc, eq, gte, inArray, lt, lte, sql, ne } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { getDb, schema } from "@/db";
import { HttpError } from "./api";
import { DEFAULT_CATEGORIES } from "./default-categories";
import { addDays, currentMonth, daysBetween, MAX_START_DAY, monthRange, shiftMonth, todayISO } from "./format";

const { categories, transactions, wishes, wishSavings, settings } = schema;

// Promesse partagée : les requêtes simultanées du premier chargement attendent la même
// initialisation au lieu d'insérer chacune les catégories (doublons).
let seeding: Promise<void> | null = null;
/** Crée les catégories par défaut au premier lancement. */
export function ensureSeeded(): Promise<void> {
  seeding ??= seedDefaultCategories().catch((e: unknown) => {
    seeding = null; // échec (base injoignable…) : on réessaiera au prochain appel
    throw e;
  });
  return seeding;
}

async function seedDefaultCategories() {
  const db = getDb();
  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(categories);
  if (Number(count) === 0) {
    await db.insert(categories).values(DEFAULT_CATEGORIES.map((c, i) => ({ ...c, sortOrder: i })));
  }
}

export async function listCategories(includeArchived = false) {
  await ensureSeeded();
  const db = getDb();
  return db
    .select()
    .from(categories)
    .where(includeArchived ? undefined : eq(categories.archived, false))
    .orderBy(asc(categories.kind), asc(categories.sortOrder), asc(categories.id));
}

/** Vérifie que chaque catégorie existe et correspond au type de l'opération (pas de dépense dans « Salaire »).
 *  Les catégories archivées restent acceptées : on doit pouvoir corriger une ancienne opération. */
export async function assertCategoriesMatch(items: { type: "expense" | "income"; categoryId?: number | null }[]): Promise<void> {
  const ids = [...new Set(items.map((i) => i.categoryId).filter((id): id is number => typeof id === "number"))];
  if (ids.length === 0) return;
  const rows = await getDb().select({ id: categories.id, kind: categories.kind }).from(categories).where(inArray(categories.id, ids));
  for (const item of items) {
    if (item.categoryId == null) continue;
    const cat = rows.find((r) => r.id === item.categoryId);
    if (!cat) throw new HttpError(400, "Catégorie introuvable");
    if (cat.kind !== item.type) {
      throw new HttpError(400, item.type === "expense" ? "Cette catégorie est réservée aux revenus." : "Cette catégorie est réservée aux dépenses.");
    }
  }
}

// ---------- Réglages ----------
export type AppSettings = {
  firstName: string;
  expectedIncome: number; // revenu mensuel attendu
  savingsGoal: number; // objectif d'épargne mensuel
  monthStartDay: number; // jour de début du mois budgétaire (1 = mois civil, 25 = jour de paie…)
  openingBalance: number; // argent disponible avant la première opération saisie
};

export const DEFAULT_SETTINGS: AppSettings = { firstName: "", expectedIncome: 0, savingsGoal: 0, monthStartDay: 1, openingBalance: 0 };

export async function getSettings(): Promise<AppSettings> {
  const rows = await getDb().select().from(settings);
  const out: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows) out[r.key] = r.value;
  const s = out as AppSettings;
  const day = Number(s.monthStartDay);
  const opening = Number(s.openingBalance);
  return {
    ...s,
    monthStartDay: Number.isInteger(day) && day >= 1 && day <= MAX_START_DAY ? day : 1,
    openingBalance: Number.isInteger(opening) && opening >= 0 ? opening : 0,
  };
}

/** Période AAAA-MM d'une date en SQL, cohérente avec periodOf() de format.ts. */
function periodSql(startDay: number, column: AnyPgColumn = transactions.date) {
  const shift = startDay > 15 ? 1 : 0;
  return sql<string>`to_char((${column}::date - ${startDay - 1}::int) + ${shift}::int * interval '1 month', 'YYYY-MM')`;
}

/** Épargne réservée aux souhaits encore actifs (pas encore achetés ni abandonnés). */
async function reservedForWishes(): Promise<number> {
  const [r] = await getDb()
    .select({ total: sql<string>`coalesce(sum(${wishes.savedAmount}), 0)` })
    .from(wishes)
    .where(inArray(wishes.status, ["envie", "epargne"]));
  return num(r.total);
}

export async function saveSettings(patch: Partial<AppSettings>) {
  const db = getDb();
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    await db
      .insert(settings)
      .values({ key, value })
      .onConflictDoUpdate({ target: settings.key, set: { value } });
  }
  return getSettings();
}

// ---------- Statistiques ----------
const num = (v: unknown) => Number(v ?? 0);

export async function monthStats(month: string) {
  await ensureSeeded();
  const db = getDb();
  const { monthStartDay: startDay, openingBalance } = await getSettings();
  const { from, to, days } = monthRange(month, startDay);
  const period = periodSql(startDay);
  const inMonth = and(gte(transactions.date, from), lte(transactions.date, to));

  // Report : solde de départ + tout ce qui est resté avant le début de la période
  const [before] = await db
    .select({
      net: sql<string>`coalesce(sum(case when ${transactions.type} = 'income' then ${transactions.amount} else -${transactions.amount} end), 0)`,
    })
    .from(transactions)
    .where(lt(transactions.date, from));
  const carryOver = openingBalance + num(before.net);

  // Épargne mise de côté pour les souhaits pendant la période (versements - retraits)
  const [savedRow] = await db
    .select({ total: sql<string>`coalesce(sum(${wishSavings.amount}), 0)` })
    .from(wishSavings)
    .where(and(gte(wishSavings.date, from), lte(wishSavings.date, to)));
  const reserved = await reservedForWishes();

  const [totals] = await db
    .select({
      expense: sql<string>`coalesce(sum(case when ${transactions.type} = 'expense' then ${transactions.amount} end), 0)`,
      income: sql<string>`coalesce(sum(case when ${transactions.type} = 'income' then ${transactions.amount} end), 0)`,
      count: sql<string>`count(*)`,
    })
    .from(transactions)
    .where(inMonth);

  const cats = await listCategories(true);
  const spentRows = await db
    .select({
      categoryId: transactions.categoryId,
      type: transactions.type,
      total: sql<string>`sum(${transactions.amount})`,
      count: sql<string>`count(*)`,
    })
    .from(transactions)
    .where(inMonth)
    .groupBy(transactions.categoryId, transactions.type);

  const byCategory = spentRows
    .filter((r) => r.type === "expense")
    .map((r) => {
      const c = cats.find((x) => x.id === r.categoryId);
      return {
        categoryId: r.categoryId,
        name: c?.name ?? "Sans catégorie",
        icon: c?.icon ?? "❔",
        color: c?.color ?? "#94a3b8",
        budget: c?.monthlyBudget ?? null,
        spent: num(r.total),
        count: num(r.count),
      };
    })
    .sort((a, b) => b.spent - a.spent);

  // Catégories budgétées sans dépense ce mois-ci
  for (const c of cats) {
    if (c.kind === "expense" && !c.archived && c.monthlyBudget && !byCategory.some((b) => b.categoryId === c.id)) {
      byCategory.push({ categoryId: c.id, name: c.name, icon: c.icon, color: c.color, budget: c.monthlyBudget, spent: 0, count: 0 });
    }
  }

  const incomeByCategory = spentRows
    .filter((r) => r.type === "income")
    .map((r) => {
      const c = cats.find((x) => x.id === r.categoryId);
      return { categoryId: r.categoryId, name: c?.name ?? "Sans catégorie", icon: c?.icon ?? "💰", total: num(r.total) };
    });

  const dailyRows = await db
    .select({ date: transactions.date, total: sql<string>`sum(${transactions.amount})` })
    .from(transactions)
    .where(and(inMonth, eq(transactions.type, "expense")))
    .groupBy(transactions.date)
    .orderBy(asc(transactions.date));
  const daily = Array.from({ length: days }, (_, i) => {
    const d = addDays(from, i);
    return { date: d, day: Number(d.slice(8, 10)), expense: num(dailyRows.find((r) => r.date === d)?.total) };
  });

  // Tendance 6 derniers mois
  const startMonth = shiftMonth(month, -5);
  const trendRows = await db
    .select({
      month: period,
      type: transactions.type,
      total: sql<string>`sum(${transactions.amount})`,
    })
    .from(transactions)
    .where(and(gte(transactions.date, monthRange(startMonth, startDay).from), lte(transactions.date, to)))
    .groupBy(sql`1`, transactions.type);
  const trend = Array.from({ length: 6 }, (_, i) => {
    const m = shiftMonth(startMonth, i);
    return {
      month: m,
      expense: num(trendRows.find((r) => r.month === m && r.type === "expense")?.total),
      income: num(trendRows.find((r) => r.month === m && r.type === "income")?.total),
    };
  });

  const recent = await db
    .select()
    .from(transactions)
    .where(inMonth)
    .orderBy(desc(transactions.date), desc(transactions.id))
    .limit(6);

  const totalBudget = cats
    .filter((c) => c.kind === "expense" && !c.archived)
    .reduce((s, c) => s + (c.monthlyBudget ?? 0), 0);

  // Progression dans le mois (pour la projection)
  const today = todayISO();
  const elapsedDays = today < from ? 0 : today > to ? days : daysBetween(from, today);
  const expense = num(totals.expense);

  // Moyenne par catégorie des 3 mois précédents (mois avec données)
  const prevFrom = monthRange(shiftMonth(month, -3), startDay).from;
  const prevTo = addDays(from, -1);
  const prevRows = await db
    .select({
      month: period,
      categoryId: transactions.categoryId,
      total: sql<string>`sum(${transactions.amount})`,
    })
    .from(transactions)
    .where(and(eq(transactions.type, "expense"), gte(transactions.date, prevFrom), lte(transactions.date, prevTo)))
    .groupBy(sql`1`, transactions.categoryId);
  const prevMonths = new Set(prevRows.map((r) => r.month)).size;
  const avg3 = (id: number | null) =>
    prevMonths ? prevRows.filter((r) => r.categoryId === id).reduce((a, r) => a + num(r.total), 0) / prevMonths : null;

  /** Projection fin de mois par catégorie :
   *  - dépenses ponctuelles (loyer, factures) : on ne les extrapole pas, on retient la moyenne habituelle ;
   *  - dépenses fréquentes : rythme actuel si nettement au-dessus de l'habitude, sinon l'habitude. */
  const inProgress = elapsedDays > 0 && elapsedDays < days;
  const projectCategory = (spent: number, count: number, id: number | null) => {
    if (!inProgress) return spent;
    const pace = (spent / elapsedDays) * days;
    const avg = avg3(id);
    const frequent = count >= 4;
    if (avg === null || avg === 0) return Math.round(frequent ? pace : spent);
    return Math.round(Math.max(spent, frequent && pace > avg * 1.3 ? pace : avg));
  };
  const withProjection = byCategory.map((b) => ({
    ...b,
    average3: avg3(b.categoryId) === null ? null : Math.round(avg3(b.categoryId)!),
    projected: projectCategory(b.spent, b.count, b.categoryId),
  }));
  // Catégories habituelles pas encore dépensées ce mois-ci
  const missingHabitual = inProgress
    ? [...new Set(prevRows.map((r) => r.categoryId))]
        .filter((id) => !byCategory.some((b) => b.categoryId === id))
        .reduce<number>((a, id) => a + (avg3(id) ?? 0), 0)
    : 0;
  const projectedExpense = inProgress
    ? withProjection.reduce((a, b) => a + b.projected, 0) + Math.round(missingHabitual)
    : expense;

  return {
    month,
    startDay,
    from,
    to,
    days,
    elapsedDays,
    expense,
    income: num(totals.income),
    balance: num(totals.income) - expense,
    carryOver,
    available: carryOver + num(totals.income) - expense, // argent disponible = report + solde du mois
    savedForWishes: num(savedRow.total), // épargne souhaits de la période (incluse dans le disponible)
    reservedForWishes: reserved, // total réservé aux souhaits actifs, à ce jour
    count: num(totals.count),
    totalBudget,
    projectedExpense,
    byCategory: withProjection,
    incomeByCategory,
    daily,
    trend,
    recent,
  };
}

export type MonthStats = Awaited<ReturnType<typeof monthStats>>;

export type LeftoverMonth = {
  month: string;
  income: number;
  expense: number;
  leftover: number; // revenus - dépenses de la période
  saved: number; // épargne mise de côté pour les souhaits pendant la période (partie du reste)
  cumulative: number; // argent disponible en fin de période : solde de départ + cumul des restes
  inProgress: boolean; // période en cours : le reste n'est pas définitif
};

/** Reste en fin de mois pour chaque période depuis la première opération, du plus récent au plus ancien.
 *  Calculé à partir des opérations (pas d'instantané stocké) : toujours cohérent après une correction. */
export async function leftoverHistory(): Promise<LeftoverMonth[]> {
  const db = getDb();
  const { monthStartDay: startDay, openingBalance } = await getSettings();
  const period = periodSql(startDay);
  const rows = await db
    .select({
      month: period,
      income: sql<string>`coalesce(sum(case when ${transactions.type} = 'income' then ${transactions.amount} end), 0)`,
      expense: sql<string>`coalesce(sum(case when ${transactions.type} = 'expense' then ${transactions.amount} end), 0)`,
    })
    .from(transactions)
    .groupBy(sql`1`)
    .orderBy(sql`1`);
  const savedRows = await db
    .select({ month: periodSql(startDay, wishSavings.date), total: sql<string>`sum(${wishSavings.amount})` })
    .from(wishSavings)
    .groupBy(sql`1`)
    .orderBy(sql`1`);
  if (rows.length === 0 && savedRows.length === 0) return [];

  const current = currentMonth(startDay);
  const months = [...rows, ...savedRows].map((r) => r.month).sort();
  const first = months[0];
  const last = months[months.length - 1] > current ? months[months.length - 1] : current;
  const history: LeftoverMonth[] = [];
  let cumulative = openingBalance;
  // Parcourt chaque période sans trou, y compris les mois sans opération
  for (let m = first; m <= last; m = shiftMonth(m, 1)) {
    const r = rows.find((x) => x.month === m);
    const income = num(r?.income);
    const expense = num(r?.expense);
    const saved = num(savedRows.find((x) => x.month === m)?.total);
    cumulative += income - expense;
    history.push({ month: m, income, expense, leftover: income - expense, saved, cumulative, inProgress: m >= current });
  }
  return history.reverse();
}

/** Données compactes et chiffrées envoyées à Gemini : l'IA interprète, le serveur calcule. */
export async function buildAiContext(month: string) {
  const db = getDb();
  const [stats, appSettings, cats, history] = await Promise.all([
    monthStats(month),
    getSettings(),
    listCategories(true),
    leftoverHistory(),
  ]);
  const catName = (id: number | null) => cats.find((c) => c.id === id)?.name ?? "Sans catégorie";

  // Historique par catégorie sur les 6 mois précédents (hors mois courant)
  const histStart = shiftMonth(month, -6);
  const histEnd = addDays(stats.from, -1);
  const histRows = await db
    .select({
      month: periodSql(stats.startDay),
      categoryId: transactions.categoryId,
      total: sql<string>`sum(${transactions.amount})`,
    })
    .from(transactions)
    .where(and(eq(transactions.type, "expense"), gte(transactions.date, monthRange(histStart, stats.startDay).from), lte(transactions.date, histEnd)))
    .groupBy(sql`1`, transactions.categoryId);

  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(histStart, i));
  const monthsWithData = months.filter((m) => histRows.some((r) => r.month === m));
  const catIds = [...new Set([...histRows.map((r) => r.categoryId), ...stats.byCategory.map((b) => b.categoryId)])];

  const categoriesTable = catIds.map((id) => {
    const series = months.map((m) => num(histRows.find((r) => r.month === m && r.categoryId === id)?.total));
    const last3 = monthsWithData.slice(-3).map((m) => num(histRows.find((r) => r.month === m && r.categoryId === id)?.total));
    const avg3 = last3.length ? Math.round(last3.reduce((a, b) => a + b, 0) / last3.length) : null;
    const current = stats.byCategory.find((b) => b.categoryId === id);
    const c = cats.find((x) => x.id === id);
    const spent = current?.spent ?? 0;
    return {
      categorie: catName(id),
      budget_mensuel: c?.monthlyBudget ?? null,
      depense_mois_en_cours: spent,
      projection_fin_de_mois: current?.projected ?? spent,
      moyenne_3_derniers_mois: avg3,
      historique_6_mois: Object.fromEntries(months.map((m, i) => [m, series[i]])),
    };
  });

  const { from, to } = stats;
  const biggest = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.type, "expense"), gte(transactions.date, from), lte(transactions.date, to)))
    .orderBy(desc(transactions.amount))
    .limit(12);

  const wishList = await db
    .select()
    .from(wishes)
    .where(and(ne(wishes.status, "achete"), ne(wishes.status, "abandonne")))
    .orderBy(asc(wishes.priority), asc(wishes.createdAt));

  const avgIncome3 = (() => {
    const t = stats.trend.slice(0, 5).filter((x) => x.income > 0).slice(-3);
    return t.length ? Math.round(t.reduce((a, b) => a + b.income, 0) / t.length) : null;
  })();
  const avgExpense3 = (() => {
    const t = stats.trend.slice(0, 5).filter((x) => x.expense > 0).slice(-3);
    return t.length ? Math.round(t.reduce((a, b) => a + b.expense, 0) / t.length) : null;
  })();

  return {
    devise: "FCFA (XAF)",
    date_du_jour: todayISO(),
    mois_analyse: month,
    // Le « mois » est une période budgétaire qui peut commencer au jour de paie (ex. 25 déc. → 24 janv.)
    periode_du_mois: { du: stats.from, au: stats.to, jour_de_debut: stats.startDay },
    jours_ecoules: stats.elapsedDays,
    jours_dans_le_mois: stats.days,
    reglages: {
      prenom: appSettings.firstName || null,
      revenu_mensuel_attendu: appSettings.expectedIncome || null,
      objectif_epargne_mensuel: appSettings.savingsGoal || null,
      solde_de_depart: appSettings.openingBalance || null,
    },
    totaux_mois: {
      depenses: stats.expense,
      revenus: stats.income,
      solde: stats.balance,
      report_mois_precedent: stats.carryOver,
      disponible: stats.available,
      // L'épargne des souhaits n'est pas une dépense : elle fait partie du disponible, mais est réservée
      epargne_souhaits_du_mois: stats.savedForWishes,
      reserve_souhaits_actifs: stats.reservedForWishes,
      disponible_libre: stats.available - stats.reservedForWishes,
      nombre_operations: stats.count,
      budget_total: stats.totalBudget || null,
      projection_depenses_fin_de_mois: stats.projectedExpense,
    },
    moyennes_3_mois_precedents: { depenses: avgExpense3, revenus: avgIncome3 },
    tendance_6_mois: stats.trend,
    // Reste (revenus - dépenses) des 12 dernières périodes jusqu'au mois analysé, et argent disponible en fin de période
    historique_reste_fin_de_mois: history
      .filter((h) => h.month <= month)
      .slice(0, 12)
      .map((h) => ({
        mois: h.month,
        reste: h.leftover,
        epargne_souhaits: h.saved,
        disponible_fin_de_periode: h.cumulative,
        en_cours: h.inProgress,
      })),
    par_categorie: categoriesTable,
    revenus_par_source: stats.incomeByCategory,
    plus_grosses_depenses_du_mois: biggest.map((t) => ({
      date: t.date,
      montant: t.amount,
      categorie: catName(t.categoryId),
      note: t.note,
      moyen: t.paymentMethod,
    })),
    souhaits_en_cours: wishList.map((w) => ({
      nom: w.name,
      prix_estime: w.estimatedPrice,
      deja_epargne: w.savedAmount,
      reste_a_epargner: Math.max(0, w.estimatedPrice - w.savedAmount),
      priorite: ["", "haute", "moyenne", "basse"][w.priority],
      date_cible: w.targetDate,
      statut: w.status,
      note: w.note,
    })),
  };
}
