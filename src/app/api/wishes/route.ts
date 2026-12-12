import { asc, desc } from "drizzle-orm";
import { body, handler, wishInput } from "@/lib/api";
import { getDb, schema } from "@/db";
import { todayISO } from "@/lib/format";

const w = schema.wishes;

export const GET = handler(async () => {
  const rows = await getDb().select().from(w).orderBy(asc(w.priority), desc(w.createdAt));
  return Response.json(rows);
});

export const POST = handler(async (req: Request) => {
  const data = await body(req, wishInput);
  const db = getDb();
  const [row] = await db.insert(w).values(data).returning();
  // Épargne déjà constituée à la création : premier versement du journal
  if (row.savedAmount > 0) {
    await db.insert(schema.wishSavings).values({ wishId: row.id, amount: row.savedAmount, date: todayISO() });
  }
  return Response.json(row, { status: 201 });
});
