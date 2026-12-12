import { and, desc, eq, gte, ilike, lte, type SQL } from "drizzle-orm";
import { handler, HttpError, transactionInput, transactionQuery } from "@/lib/api";
import { assertCategoriesMatch } from "@/lib/data";
import { getDb, schema } from "@/db";

const t = schema.transactions;

export const GET = handler(async (req: Request) => {
  const p = transactionQuery.parse(Object.fromEntries(new URL(req.url).searchParams));
  const where: SQL[] = [];
  if (p.from) where.push(gte(t.date, p.from));
  if (p.to) where.push(lte(t.date, p.to));
  if (p.type) where.push(eq(t.type, p.type));
  if (p.categoryId) where.push(eq(t.categoryId, p.categoryId));
  // % et _ tapés par l'utilisateur sont cherchés tels quels, pas comme jokers
  if (p.q) where.push(ilike(t.note, `%${p.q.replace(/[\\%_]/g, "\\$&")}%`));
  const rows = await getDb()
    .select()
    .from(t)
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(t.date), desc(t.id))
    .limit(p.limit);
  return Response.json(rows);
});

export const POST = handler(async (req: Request) => {
  const raw = await req.json().catch(() => null);
  if (!raw) throw new HttpError(400, "Corps JSON invalide");
  // Accepte un objet ou un tableau (saisie rapide multiple)
  const list = Array.isArray(raw) ? raw : [raw];
  const data = list.map((x) => transactionInput.parse(x));
  if (data.length === 0) throw new HttpError(400, "Aucune opération à enregistrer");
  await assertCategoriesMatch(data);
  const rows = await getDb().insert(t).values(data).returning();
  return Response.json(Array.isArray(raw) ? rows : rows[0], { status: 201 });
});
