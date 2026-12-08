import { GoogleGenAI } from "@google/genai";

const TIMEOUT_MS = 20_000;
const RETRIES = 1;

export type ImagePart = { mime: string; data: Buffer; label?: string };

export const aiEnabled = () => !!process.env.GEMINI_API_KEY;
const model = () => process.env.GEMINI_MODEL || "gemini-flash-latest";

let client: GoogleGenAI | null = null;

/**
 * One Gemini call that must return JSON matching `schema`.
 * Returns null when there is no key, the call times out, or it fails twice;
 * every caller has a rule-based fallback for null.
 */
export async function aiJson<T>(opts: {
  system: string;
  prompt: string;
  schema: object;
  images?: ImagePart[];
}): Promise<T | null> {
  if (!aiEnabled()) return null;
  client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

  const parts: ({ text: string } | { inlineData: { mimeType: string; data: string } })[] = [
    { text: opts.prompt },
  ];
  for (const img of opts.images ?? []) {
    if (img.label) parts.push({ text: img.label });
    parts.push({ inlineData: { mimeType: img.mime, data: img.data.toString("base64") } });
  }

  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    try {
      const res = await client.models.generateContent({
        model: model(),
        contents: [{ role: "user", parts }],
        config: {
          systemInstruction: opts.system,
          responseMimeType: "application/json",
          responseJsonSchema: opts.schema,
          temperature: 0.2,
          abortSignal: AbortSignal.timeout(TIMEOUT_MS),
        },
      });
      const text = res.text;
      if (text) return JSON.parse(text) as T;
    } catch (err) {
      const msg = (err as Error).message ?? "";
      console.error(`Gemini call failed (attempt ${attempt + 1}):`, msg);
      // Out of quota: retrying would only burn more quota. Use the fallback straight away.
      if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) return null;
    }
  }
  return null;
}
