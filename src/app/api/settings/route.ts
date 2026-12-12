import { z } from "zod";
import { body, handler } from "@/lib/api";
import { getSettings, saveSettings } from "@/lib/data";
import { MAX_START_DAY } from "@/lib/format";

export const GET = handler(async () => Response.json(await getSettings()));

export const PUT = handler(async (req: Request) => {
  const patch = await body(
    req,
    z.object({
      firstName: z.string().trim().max(60).optional(),
      expectedIncome: z.coerce.number().int().min(0).optional(),
      savingsGoal: z.coerce.number().int().min(0).optional(),
      monthStartDay: z.coerce.number().int().min(1).max(MAX_START_DAY).optional(),
      openingBalance: z.coerce.number().int().min(0).optional(),
    }),
  );
  return Response.json(await saveSettings(patch));
});
