import "server-only";
import { connection } from "next/server";
import { z } from "zod";
import { MAX_TRANSACTIONS } from "./format";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Enveloppe un handler : rend la route dynamique et transforme les erreurs en JSON. */
export function handler<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    await connection();
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
      if (e instanceof z.ZodError) {
        const msg = e.issues.map((i) => `${i.path.join(".") || "champ"} : ${i.message}`).join(" · ");
        return Response.json({ error: msg }, { status: 400 });
      }
      // Détail technique (requête SQL, connexion…) dans les logs seulement, pas dans la réponse
      console.error(e);
      return Response.json({ error: "Erreur serveur, réessaie dans un instant." }, { status: 500 });
    }
  };
}

export async function body<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  let data: unknown;
  try {
    data = await req.json();
  } catch {
    throw new HttpError(400, "Corps JSON invalide");
  }
  return schema.parse(data);
}

export function idParam(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, "Identifiant invalide");
  return id;
}

// ---- Schémas de validation ----
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date au format AAAA-MM-JJ");
const amount = z.coerce.number().int("montant entier").positive("doit être > 0").max(1e12);

// Schémas « patch » sans valeurs par défaut (en Zod 4, .partial() conserve les défauts
// et écraserait des champs non envoyés), puis versions « création » avec défauts.
export const transactionPatch = z.object({
  type: z.enum(["expense", "income"]),
  amount,
  categoryId: z.coerce.number().int().positive().nullable().optional(),
  date: isoDate,
  note: z.string().trim().max(500).nullable().optional(),
  paymentMethod: z.string().trim().max(50).nullable().optional(),
}).partial();
export const transactionInput = transactionPatch.required({ amount: true, date: true }).extend({
  type: z.enum(["expense", "income"]).default("expense"),
});

export const categoryPatch = z.object({
  name: z.string().trim().min(1).max(60),
  icon: z.string().trim().min(1).max(16),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  kind: z.enum(["expense", "income"]),
  monthlyBudget: z.coerce.number().int().min(0).nullable().optional(),
  archived: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
}).partial();
export const categoryInput = categoryPatch.required({ name: true }).extend({
  icon: z.string().trim().min(1).max(16).default("📦"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#64748b"),
  kind: z.enum(["expense", "income"]).default("expense"),
});

export const wishPatch = z.object({
  name: z.string().trim().min(1).max(120),
  estimatedPrice: amount,
  savedAmount: z.coerce.number().int().min(0),
  priority: z.coerce.number().int().min(1).max(3),
  targetDate: isoDate.nullable().optional(),
  status: z.enum(["envie", "epargne", "achete", "abandonne"]),
  categoryId: z.coerce.number().int().positive().nullable().optional(),
  url: z.string().trim().max(500).nullable().optional(),
  note: z.string().trim().max(1000).nullable().optional(),
}).partial();
export const wishInput = wishPatch.required({ name: true, estimatedPrice: true }).extend({
  savedAmount: z.coerce.number().int().min(0).default(0),
  priority: z.coerce.number().int().min(1).max(3).default(2),
  status: z.enum(["envie", "epargne", "achete", "abandonne"]).default("envie"),
});

/** Filtres de GET /api/transactions (paramètres d'URL). */
export const transactionQuery = z.object({
  from: isoDate.optional(),
  to: isoDate.optional(),
  type: z.enum(["expense", "income"]).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  q: z.string().trim().min(1).max(100).optional(),
  limit: z.coerce.number().int().positive().max(MAX_TRANSACTIONS).default(500),
});

export const monthParam = z
  .string()
  .regex(/^\d{4}-\d{2}$/)
  .optional();
