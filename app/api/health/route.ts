import { GoogleGenAI } from "@google/genai";
import { MODELS } from "@/lib/ai";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Diagnoses the AI connection: one tiny structured call per configured model. Never returns the key. */
export async function GET() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return Response.json({ ai: false, reason: "GEMINI_API_KEY is not set" });
  const ai = new GoogleGenAI({ apiKey: key });
  const scrub = (s: string) => s.split(key).join("***").slice(0, 300);
  const results = await Promise.all(
    MODELS.map(async (model) => {
      const t = Date.now();
      try {
        const r = await ai.models.generateContent({
          model,
          contents: "Is a wallet an accessory? Answer in the JSON format.",
          config: {
            responseMimeType: "application/json",
            responseJsonSchema: { type: "object", properties: { yes: { type: "boolean" } }, required: ["yes"] },
            abortSignal: AbortSignal.timeout(30_000),
          },
        });
        return { model, ok: true, ms: Date.now() - t, text: r.text?.slice(0, 80) };
      } catch (e) {
        return { model, ok: false, ms: Date.now() - t, error: scrub(String((e as Error).message ?? e)) };
      }
    }),
  );
  return Response.json({ ai: results.some((r) => r.ok), models: results });
}
