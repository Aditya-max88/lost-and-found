import { aiJson, type ImagePart } from "../ai";
import { locationScore } from "../campus";
import { combineScore, ruleAppearance, timeScore } from "../scoring";
import type { Facts, Item, ScoreParts } from "../types";

export type Scored = {
  candidateId: string;
  parts: ScoreParts;
  score: number;
  reasons: string[];
  fallback: boolean;
};

const MAX_CANDIDATES = 5;

const emptyFacts: Facts = { category: "", brand: "", colour: "", visibleText: "", marks: [], summary: "" };

const SYSTEM = `You are the Matcher Agent of a campus Lost & Found platform.
Compare one LOST item against FOUND candidates (or one FOUND item against LOST candidates) and rate how likely each
pair is the same physical item, from 0 to 100, using category, brand, colour, visible text, features and photos.
Different categories are almost always 0. Reasons must be short and general ("same colour and brand") and must
NOT reveal specific identifying details such as names, numbers, stickers or contents.`;

const schema = {
  type: "object",
  properties: {
    ratings: {
      type: "array",
      items: {
        type: "object",
        properties: {
          candidate: { type: "string" },
          appearance: { type: "integer", minimum: 0, maximum: 100 },
          reason: { type: "string" },
        },
        required: ["candidate", "appearance", "reason"],
      },
    },
  },
  required: ["ratings"],
};

const describe = (i: Item) => {
  const f = i.factsPublic ?? emptyFacts;
  return `category=${f.category}; brand=${f.brand}; colour=${f.colour}; text=${f.visibleText}; features=${f.marks.join(", ")}; summary=${f.summary}; reporter's words="${i.title}. ${i.description}"`;
};

/** Rank candidates against a new item. Location and time are always rule-based; appearance comes from Gemini when available. */
export async function scoreCandidates(
  newItem: Item,
  candidates: Item[],
  photos: Map<string, ImagePart>,
): Promise<Scored[]> {
  const pool = candidates.slice(0, MAX_CANDIDATES);
  if (pool.length === 0) return [];

  const lostOf = (c: Item) => (newItem.kind === "lost" ? newItem : c);
  const foundOf = (c: Item) => (newItem.kind === "found" ? newItem : c);

  const images: ImagePart[] = [];
  const mine = photos.get(newItem.id);
  if (mine) images.push({ ...mine, label: "Photo of the NEW item:" });
  pool.forEach((c, n) => {
    const p = photos.get(c.id);
    if (p) images.push({ ...p, label: `Photo of candidate C${n + 1}:` });
  });

  const ai = await aiJson<{ ratings: { candidate: string; appearance: number; reason: string }[] }>({
    system: SYSTEM,
    prompt:
      `NEW ${newItem.kind.toUpperCase()} item: ${describe(newItem)}\n\nCandidates:\n` +
      pool.map((c, n) => `C${n + 1}: ${describe(c)}`).join("\n") +
      `\n\nReturn one rating per candidate, using the ids C1..C${pool.length}.`,
    schema,
    images,
  });

  return pool
    .map((c, n) => {
      const lost = lostOf(c);
      const found = foundOf(c);
      const rating = ai?.ratings.find((r) => r.candidate === `C${n + 1}`);
      const appearance = rating
        ? Math.max(0, Math.min(100, Math.round(rating.appearance)))
        : ruleAppearance(lost.factsPublic ?? emptyFacts, found.factsPublic ?? emptyFacts);
      const location = locationScore(lost.location, found.location);
      const time = timeScore(lost.lostFrom ?? lost.createdAt, lost.lostTo ?? lost.lostFrom ?? lost.createdAt, found.foundAt ?? found.createdAt);
      const parts = { appearance, location, time };
      const reasons = [
        `Looks ${appearance}% alike: ${rating?.reason ?? "same type of item, compared by colour and brand"}`,
        `Place ${location}%: lost near ${lost.location}, found at ${found.location}`,
        `Time ${time}%: ${time === 100 ? "found within the time it went missing" : time === 0 ? "timing doesn't fit" : "found some time after it went missing"}`,
      ];
      return { candidateId: c.id, parts, score: combineScore(parts), reasons, fallback: !rating };
    })
    .sort((a, b) => b.score - a.score);
}
