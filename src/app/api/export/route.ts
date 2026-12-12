import { asc } from "drizzle-orm";
import { handler } from "@/lib/api";
import { getDb, schema } from "@/db";
import { todayISO } from "@/lib/format";

/** Export JSON complet ou CSV des opérations (?format=csv). */
export const GET = handler(async (req: Request) => {
  const db = getDb();
  const format = new URL(req.url).searchParams.get("format");
  const [categories, transactions, wishes, wishSavings, settings] = await Promise.all([
    db.select().from(schema.categories).orderBy(asc(schema.categories.id)),
    db.select().from(schema.transactions).orderBy(asc(schema.transactions.date), asc(schema.transactions.id)),
    db.select().from(schema.wishes).orderBy(asc(schema.wishes.id)),
    db.select().from(schema.wishSavings).orderBy(asc(schema.wishSavings.date), asc(schema.wishSavings.id)),
    db.select().from(schema.settings),
  ]);
  if (format === "csv") {
    const name = (id: number | null) => categories.find((c) => c.id === id)?.name ?? "";
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [
      "date;type;montant;categorie;moyen_de_paiement;note",
      ...transactions.map((t) =>
        [t.date, t.type === "expense" ? "depense" : "revenu", t.amount, esc(name(t.categoryId)), esc(t.paymentMethod), esc(t.note)].join(";"),
      ),
    ];
    return new Response("﻿" + lines.join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="fina-operations-${todayISO()}.csv"`,
      },
    });
  }
  return new Response(JSON.stringify({ exportedAt: new Date().toISOString(), categories, transactions, wishes, wishSavings, settings }, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="fina-sauvegarde-${todayISO()}.json"`,
    },
  });
});
