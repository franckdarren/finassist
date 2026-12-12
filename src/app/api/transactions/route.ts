import { and, desc, eq, gte, ilike, lte, type SQL } from "drizzle-orm";
import { handler, HttpError, transactionInput } from "@/lib/api";
import { getDb, schema } from "@/db";

const t = schema.transactions;

export const GET = handler(async (req: Request) => {
  const p = new URL(req.url).searchParams;
  const where: SQL[] = [];
  if (p.get("from")) where.push(gte(t.date, p.get("from")!));
  if (p.get("to")) where.push(lte(t.date, p.get("to")!));
  if (p.get("type") === "expense" || p.get("type") === "income") where.push(eq(t.type, p.get("type") as "expense" | "income"));
  if (p.get("categoryId")) where.push(eq(t.categoryId, Number(p.get("categoryId"))));
  if (p.get("q")) where.push(ilike(t.note, `%${p.get("q")}%`));
  const limit = Math.min(Number(p.get("limit") || 500), 2000);
  const rows = await getDb()
    .select()
    .from(t)
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(t.date), desc(t.id))
    .limit(limit);
  return Response.json(rows);
});

export const POST = handler(async (req: Request) => {
  const raw = await req.json().catch(() => null);
  if (!raw) throw new HttpError(400, "Corps JSON invalide");
  // Accepte un objet ou un tableau (saisie rapide multiple)
  const list = Array.isArray(raw) ? raw : [raw];
  const data = list.map((x) => transactionInput.parse(x));
  const rows = await getDb().insert(t).values(data).returning();
  return Response.json(Array.isArray(raw) ? rows : rows[0], { status: 201 });
});
