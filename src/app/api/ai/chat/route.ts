import { z } from "zod";
import { body, handler } from "@/lib/api";
import { buildAiContext, getSettings } from "@/lib/data";
import { streamText, textStreamResponse } from "@/lib/gemini";
import { currentMonth } from "@/lib/format";
import { getDb, schema } from "@/db";

export const maxDuration = 60;

export const POST = handler(async (req: Request) => {
  const { messages, month, save } = await body(
    req,
    z.object({
      messages: z
        .array(z.object({ role: z.enum(["user", "model"]), text: z.string().min(1).max(4000) }))
        .min(1)
        .max(40),
      month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
      save: z.boolean().default(false),
    }),
  );
  const period = month ?? currentMonth((await getSettings()).monthStartDay);
  const ctx = await buildAiContext(period);
  const history = messages.slice(-12);
  const contents = [
    { role: "user", parts: [{ text: `Voici mes données financières à jour (JSON) :\n${JSON.stringify(ctx)}` }] },
    { role: "model", parts: [{ text: "Bien reçu, je m'appuierai sur ces chiffres." }] },
    ...history.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
  ];
  const { stream, model } = await streamText({ contents, temperature: 0.5 });
  const question = history[history.length - 1].text;
  return textStreamResponse(
    stream,
    async (full) => {
      if (save && full.trim())
        await getDb().insert(schema.aiReports).values({ kind: "question", period, question, content: full, model });
    },
    { "X-Model": model },
  );
});
