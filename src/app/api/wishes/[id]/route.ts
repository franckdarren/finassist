import { eq, sql } from "drizzle-orm";
import { body, handler, HttpError, idParam, wishPatch } from "@/lib/api";
import { getDb, schema } from "@/db";
import { todayISO } from "@/lib/format";

type Ctx = RouteContext<"/api/wishes/[id]">;
const w = schema.wishes;

export const PATCH = handler(async (req: Request, ctx: Ctx) => {
  const id = idParam((await ctx.params).id);
  const data = await body(req, wishPatch);
  const db = getDb();
  const [before] = await db.select({ savedAmount: w.savedAmount }).from(w).where(eq(w.id, id));
  if (!before) throw new HttpError(404, "Souhait introuvable");
  const [row] = await db.update(w).set(data).where(eq(w.id, id)).returning();
  if (!row) throw new HttpError(404, "Souhait introuvable");
  // Journalise la variation d'épargne (versement, retrait ou correction) à la date du jour
  const delta = row.savedAmount - before.savedAmount;
  if (delta !== 0) await db.insert(schema.wishSavings).values({ wishId: id, amount: delta, date: todayISO() });
  return Response.json(row);
});

/** Supprime le souhait, sauf s'il a un historique d'épargne : l'effacer changerait l'« épargné »
 *  des mois passés. Dans ce cas, un souhait actif est passé en « abandonné » (comme l'archivage des catégories). */
export const DELETE = handler(async (_req: Request, ctx: Ctx) => {
  const id = idParam((await ctx.params).id);
  const db = getDb();
  const [wish] = await db.select({ status: w.status }).from(w).where(eq(w.id, id));
  if (!wish) throw new HttpError(404, "Souhait introuvable");

  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.wishSavings)
    .where(eq(schema.wishSavings.wishId, id));
  if (Number(n) > 0) {
    if (wish.status === "envie" || wish.status === "epargne") {
      await db.update(w).set({ status: "abandonne" }).where(eq(w.id, id));
      return Response.json({ abandoned: true });
    }
    throw new HttpError(409, "Ce souhait a un historique d'épargne : il est conservé pour garder tes chiffres des mois passés.");
  }

  // Les opérations liées (achat) restent, sans lien vers le souhait disparu
  await db.update(schema.transactions).set({ wishId: null }).where(eq(schema.transactions.wishId, id));
  await db.delete(w).where(eq(w.id, id));
  return Response.json({ deleted: true });
});
