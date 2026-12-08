import { GoogleGenAI } from "@google/genai";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Diagnoses the AI connection: tries one tiny call and lists usable models. Never returns the key. */
export async function GET() {
  const key = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || "gemini-flash-latest";
  if (!key) return Response.json({ ai: false, reason: "GEMINI_API_KEY is not set" });
  const ai = new GoogleGenAI({ apiKey: key });
  const scrub = (s: string) => s.split(key).join("***").slice(0, 400);
  let call: unknown;
  try {
    const r = await ai.models.generateContent({
      model,
      contents: "Reply with JSON {\"ok\": true}",
      config: { responseMimeType: "application/json", abortSignal: AbortSignal.timeout(20_000) },
    });
    call = { ok: true, text: r.text?.slice(0, 100) };
  } catch (e) {
    call = { ok: false, error: scrub(String((e as Error).message ?? e)) };
  }
  const models: string[] = [];
  try {
    const pager = await ai.models.list();
    for await (const m of pager) {
      if (m.name && /flash/i.test(m.name)) models.push(m.name);
      if (models.length > 30) break;
    }
  } catch (e) {
    models.push("list failed: " + scrub(String((e as Error).message ?? e)));
  }
  return Response.json({ ai: true, model, keyLength: key.length, call, flashModels: models });
}
