import { eq } from "drizzle-orm";
import { handler, idParam } from "@/lib/api";
import { getDb, schema } from "@/db";

export const DELETE = handler(async (_req: Request, ctx: RouteContext<"/api/ai/reports/[id]">) => {
  const id = idParam((await ctx.params).id);
  await getDb().delete(schema.aiReports).where(eq(schema.aiReports.id, id));
  return Response.json({ deleted: true });
});
