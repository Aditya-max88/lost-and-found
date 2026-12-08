import { GoogleGenAI } from "@google/genai";
import { MODELS } from "@/lib/ai";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Diagnoses the AI connection: one tiny structured call per configured model. Never returns the key. */
export async function GET(req: Request) {
  const key = process.env.GEMINI_API_KEY;
  const secret = process.env.HEALTH_SECRET;
  const detailed = !!secret && new URL(req.url).searchParams.get("secret") === secret;
  if (!key) return Response.json({ ai: false });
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
  const ok = results.some((r) => r.ok);
  return Response.json(detailed ? { ai: ok, models: results } : { ai: ok });
}
