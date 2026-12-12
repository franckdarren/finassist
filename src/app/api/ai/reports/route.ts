import { desc } from "drizzle-orm";
import { handler } from "@/lib/api";
import { getDb, schema } from "@/db";

export const GET = handler(async () => {
  const rows = await getDb().select().from(schema.aiReports).orderBy(desc(schema.aiReports.createdAt)).limit(50);
  return Response.json(rows);
});
