import { eq } from "drizzle-orm";
import { body, handler, HttpError, idParam, wishPatch } from "@/lib/api";
import { getDb, schema } from "@/db";

type Ctx = RouteContext<"/api/wishes/[id]">;
const w = schema.wishes;

export const PATCH = handler(async (req: Request, ctx: Ctx) => {
  const id = idParam((await ctx.params).id);
  const data = await body(req, wishPatch);
  const [row] = await getDb().update(w).set(data).where(eq(w.id, id)).returning();
  if (!row) throw new HttpError(404, "Souhait introuvable");
  return Response.json(row);
});

export const DELETE = handler(async (_req: Request, ctx: Ctx) => {
  const id = idParam((await ctx.params).id);
  await getDb().delete(w).where(eq(w.id, id));
  return Response.json({ deleted: true });
});
