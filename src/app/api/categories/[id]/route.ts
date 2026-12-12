import { eq, sql } from "drizzle-orm";
import { body, categoryPatch, handler, HttpError, idParam } from "@/lib/api";
import { getDb, schema } from "@/db";

type Ctx = RouteContext<"/api/categories/[id]">;

export const PATCH = handler(async (req: Request, ctx: Ctx) => {
  const id = idParam((await ctx.params).id);
  const data = await body(req, categoryPatch);
  const [row] = await getDb().update(schema.categories).set(data).where(eq(schema.categories.id, id)).returning();
  if (!row) throw new HttpError(404, "Catégorie introuvable");
  return Response.json(row);
});

/** Supprime si inutilisée, sinon archive (pour garder l'historique). */
export const DELETE = handler(async (_req: Request, ctx: Ctx) => {
  const id = idParam((await ctx.params).id);
  const db = getDb();
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.transactions)
    .where(eq(schema.transactions.categoryId, id));
  if (Number(n) > 0) {
    await db.update(schema.categories).set({ archived: true }).where(eq(schema.categories.id, id));
    return Response.json({ archived: true });
  }
  await db.delete(schema.categories).where(eq(schema.categories.id, id));
  return Response.json({ deleted: true });
});
