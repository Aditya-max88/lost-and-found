import { aiJson } from "../ai";
import type { Item } from "../types";

const SYSTEM = `You are the Recovery Agent of a campus Lost & Found platform. The owner of a found item has been verified.
Write a short, friendly pickup plan (2-3 sentences) for the owner: where the item is kept, a sensible time to collect it
(campus hours 9am-5pm, the next available slot), and a reminder to bring their college ID and show their handoff code.
Do not invent phone numbers or names.`;

export async function recoveryPlan(found: Item): Promise<{ plan: string; fallback: boolean }> {
  const keptAt = found.keptAt || `the ${found.location} (ask at the campus Lost & Found desk)`;
  const ai = await aiJson<{ plan: string }>({
    system: SYSTEM,
    prompt: `Item: ${found.title}\nKept at: ${keptAt}\nCurrent time: ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}`,
    schema: { type: "object", properties: { plan: { type: "string" } }, required: ["plan"] },
  });
  if (ai?.plan && ai.plan.includes(keptAt.split(",")[0])) return { plan: ai.plan, fallback: false };
  return {
    plan: `Collect it from: ${keptAt}, between 9am and 5pm. Bring your college ID and show your handoff code to the person handing it over.`,
    fallback: true,
  };
}
