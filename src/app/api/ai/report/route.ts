import { z } from "zod";
import { body, handler } from "@/lib/api";
import { buildAiContext, getSettings } from "@/lib/data";
import { streamText, textStreamResponse } from "@/lib/gemini";
import { currentMonth, monthLabel } from "@/lib/format";
import { getDb, schema } from "@/db";

export const maxDuration = 60;

const KINDS = {
  bilan: (m: string) => `Fais le **bilan de ${m}**.
Structure :
## En bref — 2-3 phrases avec les chiffres clés (dépenses, revenus, solde).
## Où est passé l'argent — les principales catégories avec leur part du total en %.
## Budgets — catégories dans les clous / dépassées (montant du dépassement). Ignore cette section si aucun budget n'est défini, mais suggère d'en définir.
## Comparaison — par rapport à la moyenne des 3 mois précédents (si disponible).
## Points d'attention — grosses dépenses ou dérives notables.
## 3 actions pour le mois prochain — concrètes et chiffrées.`,
  prevision: (m: string) => `Fais mes **prévisions** à partir de ${m}.
Structure :
## Fin du mois en cours — projection des dépenses totales et par catégorie (utilise "projection_fin_de_mois"), comparaison aux budgets. Si le mois analysé est terminé, dis-le et passe directement à la suite.
## Mois prochain — dépenses attendues par catégorie (en t'appuyant sur les moyennes et la tendance), total, et revenus attendus.
## Solde et épargne prévisionnels — compare à l'objectif d'épargne s'il est défini.
## Risques et dépenses exceptionnelles à anticiper (fêtes, rentrée, factures…), selon la date du jour.
Indique ton niveau de confiance (faible si peu d'historique).`,
  souhaits: (m: string) => `Analyse ma **liste de souhaits d'achat** (contexte : ${m}).
1. Estime ma capacité d'épargne mensuelle réaliste (revenus – dépenses moyennes ; utilise le revenu attendu s'il est défini).
2. Propose un ordre d'achat recommandé (priorité, prix, reste à épargner, date cible).
3. Pour chaque souhait : montant à mettre de côté par mois et date d'achat réaliste. Présente-le en tableau.
4. Dis franchement lesquels reporter ou abandonner, et pourquoi.
S'il n'y a aucun souhait, explique comment utiliser la liste.`,
  conseils: (m: string) => `Donne-moi des **conseils d'économies** à partir de mes données (${m}).
Identifie 3 à 5 postes concrets où réduire, avec pour chacun : le constat chiffré, l'action proposée et l'économie mensuelle potentielle estimée. Termine par le total économisable.`,
} as const;

export const POST = handler(async (req: Request) => {
  const { kind, month } = await body(
    req,
    z.object({
      kind: z.enum(["bilan", "prevision", "souhaits", "conseils"]),
      month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
    }),
  );
  const period = month ?? currentMonth((await getSettings()).monthStartDay);
  const ctx = await buildAiContext(period);
  const prompt = `${KINDS[kind](monthLabel(period))}

Données (JSON) :
${JSON.stringify(ctx)}`;

  const { stream, model } = await streamText({ contents: prompt });
  return textStreamResponse(
    stream,
    async (full) => {
      if (full.trim()) await getDb().insert(schema.aiReports).values({ kind, period, content: full, model });
    },
    { "X-Model": model },
  );
});
