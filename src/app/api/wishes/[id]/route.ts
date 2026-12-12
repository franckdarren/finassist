import { eq } from "drizzle-orm";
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

export const DELETE = handler(async (_req: Request, ctx: Ctx) => {
  const id = idParam((await ctx.params).id);
  await getDb().delete(w).where(eq(w.id, id));
  return Response.json({ deleted: true });
});
