import { aiJson, type ImagePart } from "../ai";
import type { Facts, Item } from "../types";

export const CATEGORIES = [
  "id card", "wallet", "phone", "earphones", "laptop", "charger", "keys", "bottle", "bag",
  "book", "calculator", "watch", "glasses", "umbrella", "jewellery", "clothing", "other",
];

const KEYWORDS: Record<string, string[]> = {
  "id card": ["id card", "identity card", "college id", "id-card", "aadhaar", "license", "licence"],
  wallet: ["wallet", "purse"],
  phone: ["phone", "mobile", "iphone", "samsung", "redmi", "oneplus", "realme", "vivo", "oppo"],
  earphones: ["earphone", "earbud", "airpods", "headphone", "headset", "buds"],
  laptop: ["laptop", "macbook", "notebook computer"],
  charger: ["charger", "cable", "adapter", "power bank", "powerbank"],
  keys: ["key", "keychain"],
  bottle: ["bottle", "flask", "sipper"],
  bag: ["bag", "backpack", "pouch"],
  book: ["book", "notebook", "textbook", "record"],
  calculator: ["calculator"],
  watch: ["watch", "smartwatch", "band"],
  glasses: ["glasses", "spectacles", "specs", "sunglasses"],
  umbrella: ["umbrella"],
  jewellery: ["ring", "chain", "bracelet", "earring", "necklace", "jewellery", "jewelry"],
  clothing: ["jacket", "hoodie", "sweater", "cap", "scarf", "shirt"],
};

const COLOURS = ["black", "white", "brown", "blue", "red", "green", "grey", "gray", "silver", "gold", "pink", "purple", "yellow", "orange", "beige"];

export type IntakeResult = { publicFacts: Facts; secretFacts: string[]; fallback: boolean; isBelonging: boolean };

function ruleFacts(text: string): Facts {
  const t = ` ${text.toLowerCase()} `;
  const category = Object.entries(KEYWORDS).find(([, words]) => words.some((w) => t.includes(w)))?.[0] ?? "other";
  let colour = COLOURS.find((c) => new RegExp(`\\b${c}\\b`).test(t)) ?? "";
  if (colour === "gray") colour = "grey";
  return { category, brand: "", colour, visibleText: "", marks: [], summary: text.slice(0, 140) };
}

const factsSchema = {
  type: "object",
  properties: {
    isBelonging: {
      type: "boolean",
      description: "true only if this report is about a physical personal belonging. false for people, animals, jokes, nonsense or abstract things.",
    },
    category: { type: "string", enum: CATEGORIES },
    brand: { type: "string", description: "Brand or model if identifiable, else empty" },
    colour: { type: "string", description: "Main colour, one lowercase word" },
    visibleText: { type: "string", description: "Readable text on the item. For ID cards give only the institution and first name initial, never full ID numbers." },
    marks: { type: "array", items: { type: "string" }, description: "General distinguishing features safe to show publicly (shape, material, size)" },
    summary: { type: "string", description: "One short neutral sentence describing the item" },
    secretFacts: {
      type: "array",
      items: { type: "string" },
      description: "Specific details only the true owner would know (stickers, scratches, cracks, wallpaper, contents, names, case design). Empty for lost items.",
    },
  },
  required: ["isBelonging", "category", "brand", "colour", "visibleText", "marks", "summary", "secretFacts"],
};

const SYSTEM = `You are the Intake Agent of a campus Lost & Found platform.
You turn a report (text and possibly a photo) into structured facts.
For FOUND items, split what you see: general facts go in the public fields (they will appear on a public board),
and specific identifying details go in secretFacts (they are hidden and later used to quiz claimants).
Public fields must not give away the secret details. Be factual; never invent details you cannot see or read.`;

export async function intake(item: Item, photo?: ImagePart): Promise<IntakeResult> {
  const text = `${item.title}. ${item.description}`;
  const ai = await aiJson<Facts & { secretFacts: string[]; isBelonging: boolean }>({
    system: SYSTEM,
    prompt: `Report type: ${item.kind.toUpperCase()}\nTitle: ${item.title}\nDescription: ${item.description}\nLocation: ${item.location}\n${photo ? "A photo of the item follows." : "No photo was provided; use only the text."}`,
    schema: factsSchema,
    images: photo ? [photo] : [],
  });
  if (!ai) return { publicFacts: ruleFacts(text), secretFacts: [], fallback: true, isBelonging: true };

  const { secretFacts, isBelonging, ...facts } = ai;
  return {
    publicFacts: { ...facts, colour: (facts.colour || "").toLowerCase(), marks: facts.marks ?? [] },
    secretFacts: item.kind === "found" ? (secretFacts ?? []).slice(0, 8) : [],
    fallback: false,
    isBelonging: isBelonging !== false,
  };
}
