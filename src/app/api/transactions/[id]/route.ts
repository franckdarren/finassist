import { and, eq } from "drizzle-orm";
import { body, handler, HttpError, idParam, transactionPatch } from "@/lib/api";
import { assertCategoriesMatch } from "@/lib/data";
import { getDb, schema } from "@/db";

type Ctx = RouteContext<"/api/transactions/[id]">;
const t = schema.transactions;
const w = schema.wishes;

export const PATCH = handler(async (req: Request, ctx: Ctx) => {
  const id = idParam((await ctx.params).id);
  const data = await body(req, transactionPatch);
  const db = getDb();
  const [before] = await db.select({ type: t.type, categoryId: t.categoryId }).from(t).where(eq(t.id, id));
  if (!before) throw new HttpError(404, "Opération introuvable");
  // Contrôle sur l'état final : un PATCH peut ne changer que le type ou que la catégorie
  await assertCategoriesMatch([
    { type: data.type ?? before.type, categoryId: data.categoryId === undefined ? before.categoryId : data.categoryId },
  ]);
  const [row] = await db.update(t).set(data).where(eq(t.id, id)).returning();
  if (!row) throw new HttpError(404, "Opération introuvable");
  return Response.json(row);
});

export const DELETE = handler(async (_req: Request, ctx: Ctx) => {
  const id = idParam((await ctx.params).id);
  const db = getDb();
  const [deleted] = await db.delete(t).where(eq(t.id, id)).returning({ wishId: t.wishId });
  // Supprimer la dépense d'un souhait acheté annule l'achat : le souhait redevient actif
  let wishReactivated = false;
  if (deleted?.wishId) {
    const [wish] = await db.select({ savedAmount: w.savedAmount }).from(w).where(and(eq(w.id, deleted.wishId), eq(w.status, "achete")));
    if (wish) {
      await db
        .update(w)
        .set({ status: wish.savedAmount > 0 ? "epargne" : "envie", purchasedAt: null })
        .where(eq(w.id, deleted.wishId));
      wishReactivated = true;
    }
  }
  return Response.json({ deleted: true, wishReactivated });
});
