import { asc, desc } from "drizzle-orm";
import { body, handler, wishInput } from "@/lib/api";
import { getDb, schema } from "@/db";

const w = schema.wishes;

export const GET = handler(async () => {
  const rows = await getDb().select().from(w).orderBy(asc(w.priority), desc(w.createdAt));
  return Response.json(rows);
});

export const POST = handler(async (req: Request) => {
  const data = await body(req, wishInput);
  const [row] = await getDb().insert(w).values(data).returning();
  return Response.json(row, { status: 201 });
});
