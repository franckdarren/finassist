import "server-only";
import { GoogleGenAI, ApiError, type Content } from "@google/genai";
import { HttpError } from "./api";

let client: GoogleGenAI | null = null;
function ai() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new HttpError(503, "GEMINI_API_KEY n'est pas configurée sur le serveur.");
  client ??= new GoogleGenAI({
    apiKey,
    // GEMINI_BASE_URL : uniquement pour les tests (serveur simulé)
    ...(process.env.GEMINI_BASE_URL ? { httpOptions: { baseUrl: process.env.GEMINI_BASE_URL } } : {}),
  });
  return client;
}

/** Modèle principal puis replis (quota gratuit dépassé, modèle retiré…). */
export function modelChain(): string[] {
  const primary = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  const fallbacks = (process.env.GEMINI_FALLBACK_MODELS || "gemini-3.5-flash-lite,gemini-2.5-flash-lite")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return [...new Set([primary, ...fallbacks])];
}

function shouldFallback(e: unknown) {
  return e instanceof ApiError && [404, 429, 500, 503].includes(e.status);
}

function friendly(e: unknown): HttpError {
  if (e instanceof HttpError) return e;
  if (e instanceof ApiError) {
    if (e.status === 429)
      return new HttpError(429, "Quota gratuit Gemini atteint pour le moment. Réessaie dans une minute (ou demain si c'est le quota journalier).");
    if (e.status === 400 || e.status === 403) return new HttpError(502, "Clé Gemini refusée ou requête invalide : " + e.message);
    return new HttpError(502, "Erreur Gemini : " + e.message);
  }
  return new HttpError(502, e instanceof Error ? e.message : "Erreur Gemini inconnue");
}

export const SYSTEM_PROMPT = `Tu es « Fina », l'assistant financier personnel de l'utilisateur, au Gabon.
Règles :
- Réponds toujours en français, de façon claire, bienveillante et directe. Tutoie l'utilisateur.
- Les montants sont en FCFA (XAF), sans décimales. Écris-les avec des espaces : 125 000 FCFA.
- Les chiffres te sont fournis en JSON déjà calculés par l'application : base-toi UNIQUEMENT sur eux. N'invente aucune transaction ni aucun chiffre. Si une donnée manque, dis-le.
- Tu peux faire des calculs simples (différences, pourcentages) mais reste cohérent avec les totaux fournis.
- Mets en forme en Markdown : titres courts (##), listes, **gras** pour les chiffres clés, tableaux si utile. Pas de blocs de code.
- Sois concret : conseils actionnables, adaptés au contexte local (Mobile Money, marché, taxis, crédit téléphone, famille…).
- Tu n'es pas un conseiller financier agréé : pas de recommandations d'investissement précises.`;

/** Génère un texte en streaming, avec repli automatique sur les modèles suivants. */
export async function streamText(opts: {
  contents: Content[] | string;
  system?: string;
  temperature?: number;
}): Promise<{ stream: AsyncGenerator<string>; model: string }> {
  let lastErr: unknown;
  for (const model of modelChain()) {
    try {
      const res = await ai().models.generateContentStream({
        model,
        contents: opts.contents,
        config: { systemInstruction: opts.system ?? SYSTEM_PROMPT, temperature: opts.temperature ?? 0.4 },
      });
      // On lit le premier morceau ici pour détecter les erreurs avant de répondre au client
      const first = await res.next();
      async function* gen() {
        if (!first.done && first.value.text) yield first.value.text;
        for await (const chunk of res) if (chunk.text) yield chunk.text;
      }
      return { stream: gen(), model };
    } catch (e) {
      lastErr = e;
      if (!shouldFallback(e)) break;
    }
  }
  throw friendly(lastErr);
}

/** Génère une réponse JSON structurée (saisie rapide). */
export async function generateJson<T>(opts: { prompt: string; schema: unknown; system?: string }): Promise<T> {
  let lastErr: unknown;
  for (const model of modelChain()) {
    try {
      const res = await ai().models.generateContent({
        model,
        contents: opts.prompt,
        config: {
          systemInstruction: opts.system,
          temperature: 0,
          responseMimeType: "application/json",
          responseJsonSchema: opts.schema,
        },
      });
      return JSON.parse(res.text ?? "null") as T;
    } catch (e) {
      lastErr = e;
      if (!shouldFallback(e)) break;
    }
  }
  throw friendly(lastErr);
}

/** Convertit un générateur de texte en Response streamée ; `onDone` reçoit le texte complet. */
export function textStreamResponse(stream: AsyncGenerator<string>, onDone?: (full: string) => Promise<void>, headers?: HeadersInit) {
  const encoder = new TextEncoder();
  let full = "";
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const piece of stream) {
          full += piece;
          controller.enqueue(encoder.encode(piece));
        }
        if (onDone) await onDone(full);
      } catch (e) {
        controller.enqueue(encoder.encode(`\n\n> ⚠️ Réponse interrompue : ${e instanceof Error ? e.message : "erreur"}`));
      } finally {
        controller.close();
      }
    },
  });
  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
}
