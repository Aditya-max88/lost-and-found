import { GoogleGenAI } from "@google/genai";

const TIMEOUT_MS = 20_000;
const RETRIES = 1;

export type ImagePart = { mime: string; data: Buffer; label?: string };

export const aiEnabled = () => !!process.env.GEMINI_API_KEY;
/** Models tried in order. If one is missing or out of quota, the next is used (each has its own free quota). */
export const MODELS = (process.env.GEMINI_MODEL || "gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.7-flash,gemini-3.6-flash,gemini-3.8-flash")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);
let preferred = 0; // index of the model that last worked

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

  for (let n = 0; n < MODELS.length; n++) {
    const model = MODELS[(preferred + n) % MODELS.length];
    for (let attempt = 0; attempt <= RETRIES; attempt++) {
      try {
        const res = await client.models.generateContent({
          model,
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
        if (text) {
          preferred = (preferred + n) % MODELS.length;
          return JSON.parse(text) as T;
        }
      } catch (err) {
        const msg = (err as Error).message ?? "";
        console.error(`Gemini ${model} failed (attempt ${attempt + 1}):`, msg.slice(0, 300));
        // Missing, overloaded or out-of-quota model: retrying the same model won't help, move to the next one.
        if (/404|NOT_FOUND|not supported|429|RESOURCE_EXHAUSTED|quota|503|UNAVAILABLE|high demand/i.test(msg)) break;
        // Bad key: no model will work.
        if (/API_KEY_INVALID|API key not valid|PERMISSION_DENIED/i.test(msg)) return null;
      }
    }
  }
  return null;
}
