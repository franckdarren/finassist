import { eq } from "drizzle-orm";
import { body, handler, HttpError, idParam, transactionPatch } from "@/lib/api";
import { getDb, schema } from "@/db";

type Ctx = RouteContext<"/api/transactions/[id]">;
const t = schema.transactions;

export const PATCH = handler(async (req: Request, ctx: Ctx) => {
  const id = idParam((await ctx.params).id);
  const data = await body(req, transactionPatch);
  const [row] = await getDb().update(t).set(data).where(eq(t.id, id)).returning();
  if (!row) throw new HttpError(404, "Opération introuvable");
  return Response.json(row);
});

export const DELETE = handler(async (_req: Request, ctx: Ctx) => {
  const id = idParam((await ctx.params).id);
  await getDb().delete(t).where(eq(t.id, id));
  return Response.json({ deleted: true });
});
