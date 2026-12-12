import {
  pgTable,
  serial,
  text,
  integer,
  bigint,
  boolean,
  date,
  timestamp,
  jsonb,
  index,
} from "drizzle-orm/pg-core";

/** Catégories de dépenses / revenus, avec budget mensuel optionnel (en XAF). */
export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  icon: text("icon").notNull().default("📦"),
  color: text("color").notNull().default("#64748b"),
  kind: text("kind", { enum: ["expense", "income"] }).notNull().default("expense"),
  monthlyBudget: bigint("monthly_budget", { mode: "number" }),
  archived: boolean("archived").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Mouvements : dépenses et revenus. Montants entiers en XAF (pas de centimes). */
export const transactions = pgTable(
  "transactions",
  {
    id: serial("id").primaryKey(),
    type: text("type", { enum: ["expense", "income"] }).notNull().default("expense"),
    amount: bigint("amount", { mode: "number" }).notNull(),
    categoryId: integer("category_id").references(() => categories.id, { onDelete: "set null" }),
    date: date("date", { mode: "string" }).notNull(),
    note: text("note"),
    paymentMethod: text("payment_method"),
    wishId: integer("wish_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("transactions_date_idx").on(t.date), index("transactions_category_idx").on(t.categoryId)],
);

/** Souhaits d'achat (wishlist) avec suivi de l'épargne. */
export const wishes = pgTable("wishes", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  estimatedPrice: bigint("estimated_price", { mode: "number" }).notNull(),
  savedAmount: bigint("saved_amount", { mode: "number" }).notNull().default(0),
  priority: integer("priority").notNull().default(2), // 1 haute, 2 moyenne, 3 basse
  targetDate: date("target_date", { mode: "string" }),
  status: text("status", { enum: ["envie", "epargne", "achete", "abandonne"] })
    .notNull()
    .default("envie"),
  categoryId: integer("category_id").references(() => categories.id, { onDelete: "set null" }),
  url: text("url"),
  note: text("note"),
  purchasedAt: date("purchased_at", { mode: "string" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Historique des bilans / prévisions générés par Gemini. */
export const aiReports = pgTable("ai_reports", {
  id: serial("id").primaryKey(),
  kind: text("kind").notNull(), // bilan | prevision | souhaits | conseils | question
  period: text("period"), // YYYY-MM
  question: text("question"),
  content: text("content").notNull(),
  model: text("model"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Réglages clé/valeur (revenu mensuel attendu, objectif d'épargne, prénom…). */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

export type Category = typeof categories.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type Wish = typeof wishes.$inferSelect;
export type AiReport = typeof aiReports.$inferSelect;
