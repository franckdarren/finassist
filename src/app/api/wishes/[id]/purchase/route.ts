import { eq } from "drizzle-orm";
import { z } from "zod";
import { body, handler, HttpError, idParam } from "@/lib/api";
import { assertCategoriesMatch } from "@/lib/data";
import { getDb, schema } from "@/db";

type Ctx = RouteContext<"/api/wishes/[id]/purchase">;

/** Marque un souhait comme acheté et enregistre la dépense correspondante. */
export const POST = handler(async (req: Request, ctx: Ctx) => {
  const id = idParam((await ctx.params).id);
  const input = await body(
    req,
    z.object({
      amount: z.coerce.number().int().positive(),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      categoryId: z.coerce.number().int().positive().nullable().optional(),
      paymentMethod: z.string().max(50).nullable().optional(),
      recordExpense: z.boolean().default(true),
    }),
  );
  const db = getDb();
  const [wish] = await db.select().from(schema.wishes).where(eq(schema.wishes.id, id));
  if (!wish) throw new HttpError(404, "Souhait introuvable");

  let transaction = null;
  if (input.recordExpense) {
    await assertCategoriesMatch([{ type: "expense", categoryId: input.categoryId ?? wish.categoryId }]);
    [transaction] = await db
      .insert(schema.transactions)
      .values({
        type: "expense",
        amount: input.amount,
        date: input.date,
        categoryId: input.categoryId ?? wish.categoryId,
        paymentMethod: input.paymentMethod,
        note: `Achat souhaité : ${wish.name}`,
        wishId: wish.id,
      })
      .returning();
  }
  const [updated] = await db
    .update(schema.wishes)
    .set({ status: "achete", purchasedAt: input.date })
    .where(eq(schema.wishes.id, id))
    .returning();
  return Response.json({ wish: updated, transaction });
});
