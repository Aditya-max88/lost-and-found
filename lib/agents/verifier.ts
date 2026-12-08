import { aiJson } from "../ai";
import type { Item } from "../types";

export const QUESTION_COUNT = 3;
export const PASS_MARK = 2;
export const MAX_ATTEMPTS = 2;

const GENERIC_QUESTIONS = [
  "Describe any sticker, mark, scratch or damage on the item.",
  "What is written on it or kept inside it (names, cards, contents)?",
  "What brand or model is it, and what does its case/cover look like?",
];

const STOP = new Set(["with", "that", "this", "there", "have", "from", "inside", "outside", "item", "about", "think", "maybe", "some", "they", "their", "what", "which", "colour", "color"]);
const words = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length >= 4 && !STOP.has(w));

const SYSTEM_Q = `You are the Verifier Agent of a campus Lost & Found platform. Someone claims a FOUND item.
Write exactly 3 short questions that only the real owner could answer, based on the hidden details.
The claimant can already see the public board (category, colour, campus area), so never ask about those.
Never include the answer in the question.`;

const SYSTEM_G = `You are the Verifier Agent of a campus Lost & Found platform. Grade a claimant's answers against the
hidden facts of a found item. Be lenient about spelling and wording but strict about facts. An answer is correct
only if it matches the hidden facts; vague answers ("I don't know", "normal one") are incorrect.`;

const hidden = (found: Item) =>
  [
    ...(found.factsSecret ?? []),
    `brand: ${found.factsPublic?.brand ?? ""}`,
    `visible text: ${found.factsPublic?.visibleText ?? ""}`,
    `finder's private description: ${found.description}`,
  ].join("\n- ");

export async function makeQuestions(found: Item): Promise<{ questions: string[]; fallback: boolean }> {
  const ai = await aiJson<{ questions: string[] }>({
    system: SYSTEM_Q,
    prompt: `Item: ${found.factsPublic?.category ?? found.title}\nHidden details:\n- ${hidden(found)}`,
    schema: {
      type: "object",
      properties: { questions: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 3 } },
      required: ["questions"],
    },
  });
  if (ai?.questions?.length === QUESTION_COUNT) return { questions: ai.questions, fallback: false };
  return { questions: GENERIC_QUESTIONS, fallback: true };
}

export async function grade(
  found: Item,
  questions: string[],
  answers: string[],
): Promise<{ correct: boolean[]; fallback: boolean }> {
  const ai = await aiJson<{ correct: boolean[] }>({
    system: SYSTEM_G,
    prompt:
      `Hidden facts:\n- ${hidden(found)}\n\n` +
      questions.map((q, n) => `Q${n + 1}: ${q}\nA${n + 1}: ${answers[n] ?? ""}`).join("\n") +
      `\n\nReturn "correct" as ${questions.length} booleans, in order.`,
    schema: {
      type: "object",
      properties: { correct: { type: "array", items: { type: "boolean" } } },
      required: ["correct"],
    },
  });
  if (ai?.correct?.length === questions.length) return { correct: ai.correct, fallback: false };

  // Fallback: an answer counts if it shares a meaningful word with the hidden facts
  // (values only, so label words like "brand" can't score).
  const known = new Set(
    words(
      [...(found.factsSecret ?? []), found.factsPublic?.brand ?? "", found.factsPublic?.visibleText ?? "", found.description].join(" "),
    ),
  );
  return {
    correct: questions.map((_, n) => words(answers[n] ?? "").some((w) => known.has(w))),
    fallback: true,
  };
}
