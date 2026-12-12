import { z } from "zod";
import { body, handler } from "@/lib/api";
import { listCategories } from "@/lib/data";
import { generateJson } from "@/lib/gemini";
import { PAYMENT_METHODS, todayISO } from "@/lib/format";

/** Saisie rapide en langage naturel : "taxi 2000, pain 500 hier, salaire 450 000" */
export const POST = handler(async (req: Request) => {
  const { text } = await body(req, z.object({ text: z.string().trim().min(2).max(1000) }));
  const cats = await listCategories();
  const names = cats.map((c) => c.name);

  const schemaJson = {
    type: "object",
    properties: {
      items: {
        type: "array",
        items: {
          type: "object",
          properties: {
            type: { type: "string", enum: ["expense", "income"] },
            amount: { type: "integer", description: "Montant en FCFA, entier positif" },
            category: { type: "string", enum: names },
            date: { type: "string", description: "AAAA-MM-JJ" },
            note: { type: "string", description: "Libellé court" },
            paymentMethod: { type: "string", enum: [...PAYMENT_METHODS, ""] },
          },
          required: ["type", "amount", "category", "date", "note"],
        },
      },
    },
    required: ["items"],
  };

  const today = todayISO();
  const result = await generateJson<{ items: { type: "expense" | "income"; amount: number; category: string; date: string; note: string; paymentMethod?: string }[] }>({
    system: `Tu extrais des opérations financières (Gabon, FCFA) d'un texte libre en français.
Aujourd'hui : ${today}. "hier", "avant-hier", "lundi"… sont relatifs à cette date.
Montants : "2k" = 2000, "1,5M" = 1500000, "5 mille" = 5000. Une phrase peut contenir plusieurs opérations.
Revenus (income) : salaire, paie, virement reçu, prime, vente, remboursement reçu… Le reste est une dépense (expense).
Catégories disponibles — dépenses : ${cats.filter((c) => c.kind === "expense").map((c) => c.name).join(", ")} ; revenus : ${cats.filter((c) => c.kind === "income").map((c) => c.name).join(", ")}.
Choisis la catégorie la plus logique (taxi/clando/carburant → Transport, crédit/forfait/data → Communication, SEEG → Eau & électricité, marché/supermarché → Alimentation).
Moyens de paiement : ${PAYMENT_METHODS.join(", ")} — laisse vide si non précisé.`,
    prompt: text,
    schema: schemaJson,
  });

  const items = (result?.items ?? [])
    .filter((i) => Number.isFinite(i.amount) && i.amount > 0)
    .map((i) => ({
      type: i.type,
      amount: Math.round(i.amount),
      categoryId: cats.find((c) => c.name === i.category)?.id ?? null,
      date: /^\d{4}-\d{2}-\d{2}$/.test(i.date) ? i.date : today,
      note: i.note || null,
      paymentMethod: i.paymentMethod || null,
    }));
  return Response.json({ items });
});
