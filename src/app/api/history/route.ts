import { handler } from "@/lib/api";
import { leftoverHistory } from "@/lib/data";

/** Historique du reste en fin de mois (revenus - dépenses) par période budgétaire. */
export const GET = handler(async () => Response.json(await leftoverHistory()));
