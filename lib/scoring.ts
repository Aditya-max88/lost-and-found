import type { Facts, ScoreParts } from "./types";

export const MATCH_THRESHOLD = 60;
export const WEIGHTS = { appearance: 0.5, location: 0.25, time: 0.25 };
const DECAY_HOURS = 72;
const HOUR = 3600_000;

/**
 * 100 when the item was found inside the window it was lost in, falling
 * linearly to 0 at 72 hours after the window. Found *before* it was lost
 * (with a small 1 h grace for sloppy times) can't be the same item: 0.
 */
export function timeScore(lostFrom: string, lostTo: string, foundAt: string): number {
  const from = Date.parse(lostFrom);
  const to = Date.parse(lostTo || lostFrom);
  const found = Date.parse(foundAt);
  if ([from, to, found].some(Number.isNaN)) return 50; // unknown time: neutral
  if (found < from - HOUR) return 0;
  if (found <= to) return 100;
  const hoursAfter = (found - to) / HOUR;
  return Math.max(0, Math.round(100 * (1 - hoursAfter / DECAY_HOURS)));
}

export function combineScore(s: ScoreParts): number {
  return Math.round(
    s.appearance * WEIGHTS.appearance + s.location * WEIGHTS.location + s.time * WEIGHTS.time,
  );
}

const norm = (s: string | undefined) => (s ?? "").trim().toLowerCase();

/** Rule-based appearance score used when the AI is unavailable. */
export function ruleAppearance(lost: Facts, found: Facts): number {
  let score = 0;
  if (norm(lost.category) && norm(lost.category) === norm(found.category)) score += 50;
  else return 0;
  if (norm(lost.colour) && norm(lost.colour) === norm(found.colour)) score += 25;
  if (norm(lost.brand) && norm(lost.brand) === norm(found.brand)) score += 25;
  return score;
}
