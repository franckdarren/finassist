import { body, categoryInput, handler } from "@/lib/api";
import { listCategories } from "@/lib/data";
import { getDb, schema } from "@/db";

export const GET = handler(async (req: Request) => {
  const all = new URL(req.url).searchParams.get("all") === "1";
  return Response.json(await listCategories(all));
});

export const POST = handler(async (req: Request) => {
  const data = await body(req, categoryInput);
  const [row] = await getDb().insert(schema.categories).values(data).returning();
  return Response.json(row, { status: 201 });
});
