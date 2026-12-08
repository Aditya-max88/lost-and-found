import type { ImagePart } from "./ai";
import { intake } from "./agents/intake";
import { scoreCandidates } from "./agents/matcher";
import { grade, makeQuestions, MAX_ATTEMPTS, MAX_FAILED_CLAIMS, PASS_MARK } from "./agents/verifier";
import { notifyText, type NoteKind, type NoteCtx } from "./agents/notifier";
import { recoveryPlan } from "./agents/recovery";
import { newHandoffCode } from "./codes";
import { MATCH_THRESHOLD } from "./scoring";
import { getStore } from "./store";
import type { Item, Match } from "./types";

/** An expected refusal (wrong token, closed claim); the API turns `status` into the HTTP code. */
export class FlowError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

const store = () => getStore();

/** How an item may be named in the public agent log: a found item's own title and details stay private. */
const publicLabel = (i: Item) => (i.kind === "lost" ? `"${i.title}"` : `a found ${i.factsPublic?.category ?? "item"}`);
const sameContact = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

async function note(item: Item, kind: NoteKind, ctx: Partial<NoteCtx> = {}) {
  await store().addNote(item.id, await notifyText(kind, { itemTitle: item.title, ...ctx }));
}

async function loadPhoto(item: Item): Promise<ImagePart | undefined> {
  if (!item.photoPath) return undefined;
  const p = await store().getPhoto(item.photoPath);
  return p ? { mime: p.mime, data: p.bytes } : undefined;
}

/**
 * Runs when a report is filed: Intake -> Matcher -> Verifier (questions) -> Notifier.
 * Safe to run in the background; every step writes to the agent log.
 */
export async function processNewItem(itemId: string): Promise<void> {
  const s = store();
  let item = await s.getItem(itemId);
  if (!item) return;
  await s.log("Intake", `New ${item.kind} report received`, `${item.kind === "lost" ? `"${item.title}"` : "An item"} reported near ${item.location}.`);

  // 1. Intake
  const photo = await loadPhoto(item);
  const facts = await intake(item, photo);
  if (!facts.isBelonging) {
    await s.updateItem(item.id, { factsPublic: facts.publicFacts, status: "rejected" });
    await s.addNote(item.id, "This report doesn't look like a personal belonging, so it won't be listed or matched. If a person is missing or in danger, contact campus security or call 112 right away.");
    await s.log("Intake", "Report declined", "The report wasn't about a physical belonging, so it was not listed.");
    return;
  }
  await s.updateItem(item.id, { factsPublic: facts.publicFacts, factsSecret: facts.secretFacts });
  item = { ...item, factsPublic: facts.publicFacts, factsSecret: facts.secretFacts };
  const f = facts.publicFacts;
  await s.log(
    "Intake",
    photo ? "Analysed photo + description" : "Analysed description",
    `Identified: ${[f.colour, item.kind === "lost" ? f.brand : "", f.category].filter(Boolean).join(" ")}.` +
      (item.kind === "found" ? ` ${facts.secretFacts.length} private detail(s) held back for verification.` : ""),
    facts.fallback,
  );
  await note(item, item.kind === "lost" ? "received_lost" : "received_found");

  // 2. Matcher: open items of the other kind, same category (when known), not already paired.
  const other = item.kind === "lost" ? "found" : "lost";
  const already = new Set((await s.listMatchesFor(item.id)).map((m) => (item!.kind === "lost" ? m.foundId : m.lostId)));
  // Only the same kind of object can match ("other" only matches "other").
  const sameCategory = (c: Item) => !c.factsPublic || c.factsPublic.category === f.category;
  const open = (await s.listItems(other, "open")).filter((c) => !already.has(c.id) && sameCategory(c));

  // Claim limits: a found item with too many failed claims, or a claimant who already failed on it, is not re-matched.
  const candidates: Item[] = [];
  for (const c of open) {
    const lostSide = item.kind === "lost" ? item : c;
    const foundSide = item.kind === "found" ? item : c;
    const failed = (await s.listMatchesFor(foundSide.id)).filter((m) => m.status === "failed");
    if (failed.length >= MAX_FAILED_CLAIMS) {
      await s.log("Verifier", "Claims locked", `${publicLabel(foundSide)} had ${failed.length} failed claims; it now needs the Lost & Found desk.`);
      continue;
    }
    let blocked = false;
    for (const m of failed) {
      const prev = await s.getItem(m.lostId);
      if (prev && sameContact(prev.contact, lostSide.contact)) blocked = true;
    }
    if (blocked) {
      await s.log("Verifier", "Repeat claim blocked", `A claimant who already failed verification for ${publicLabel(foundSide)} reported again.`);
      continue;
    }
    candidates.push(c);
  }

  if (candidates.length === 0) {
    await s.log("Matcher", "No candidates yet", `No open ${other} ${f.category} reports. Will re-check when new ones arrive.`);
    return;
  }

  const photos = new Map<string, ImagePart>();
  for (const c of [item, ...candidates.slice(0, 5)]) {
    const p = c.id === item.id ? photo : await loadPhoto(c);
    if (p) photos.set(c.id, p);
  }
  const scored = await scoreCandidates(item, candidates, photos);
  const best = scored[0];
  await s.log(
    "Matcher",
    `Compared with ${scored.length} ${other} item(s)`,
    `Best match ${best.score}%: looks ${best.parts.appearance}%, place ${best.parts.location}%, time ${best.parts.time}%.${best.score >= MATCH_THRESHOLD ? "" : " Not close enough yet."}`,
    best.fallback,
  );

  for (const sc of scored.filter((x) => x.score >= MATCH_THRESHOLD)) {
    const cand = candidates.find((c) => c.id === sc.candidateId)!;
    const lost = item.kind === "lost" ? item : cand;
    const found = item.kind === "found" ? item : cand;

    // 3. Verifier prepares the ownership quiz from the found item's hidden details.
    const q = await makeQuestions(found);
    // Two reports processed at the same moment can both find this pair: only the first one wins.
    if ((await s.listMatchesFor(lost.id)).some((m) => m.foundId === found.id)) continue;
    let match: Match;
    try {
      match = await s.createMatch({
        lostId: lost.id, foundId: found.id, score: sc.score, parts: sc.parts, reasons: sc.reasons,
        status: "pending_verification", questions: q.questions, attempts: 0,
      });
    } catch (err) {
      if (isDuplicate(err)) continue;
      throw err;
    }
    await s.log("Verifier", "Prepared ownership quiz", `3 questions for "${lost.title}" ↔ ${publicLabel(found)} (match ${sc.score}%).`, q.fallback);

    // 4. Notifier
    await note(lost, "match_owner", { score: sc.score });
    await note(found, "match_finder", { score: sc.score });
    await s.log("Notifier", "Alerted owner and finder", "Owner asked to prove it's theirs; finder told a claim is in progress.");
  }
}

const isDuplicate = (err: unknown) => /duplicate|23505|already exists/i.test(String((err as Error)?.message ?? err));

export async function submitAnswers(
  matchId: string,
  ownerToken: string,
  answers: string[],
): Promise<{ passed: boolean; attemptsLeft: number }> {
  const s = store();
  const m = await s.getMatch(matchId);
  if (!m) throw new FlowError("Match not found", 404);
  const lost = await s.getItem(m.lostId);
  const found = await s.getItem(m.foundId);
  if (!lost || !found || lost.token !== ownerToken) throw new FlowError("Not allowed", 403);
  if (m.status !== "pending_verification") throw new FlowError("This claim is closed", 409);

  const g = await grade(found, m.questions, answers.map((a) => String(a ?? "").slice(0, 300)));
  if (g.unavailable) {
    await s.log("Verifier", "Verification paused", `The AI is unavailable and ${publicLabel(found)} has no private details to check against. Attempt not counted.`, true);
    throw new FlowError("Verification is temporarily unavailable. Please try again in a few minutes, or contact the campus Lost & Found desk.", 503);
  }
  const right = g.correct.filter(Boolean).length;
  const passed = right >= PASS_MARK;
  await s.log("Verifier", passed ? "Ownership verified" : "Answers rejected", `${right}/${m.questions.length} answers matched the hidden details of ${publicLabel(found)}.`, g.fallback);

  if (passed) {
    await verify(m, lost, found);
    return { passed: true, attemptsLeft: MAX_ATTEMPTS - m.attempts - 1 };
  }

  const attempts = m.attempts + 1;
  const attemptsLeft = Math.max(0, MAX_ATTEMPTS - attempts);
  if (attemptsLeft === 0) {
    await s.updateMatch(m.id, { attempts, status: "failed" });
    await note(lost, "failed_owner");
    await note(found, "failed_finder");
    await s.log("Notifier", "Claim rejected", `Too many wrong answers for ${publicLabel(found)}. Finder informed; item stays safe.`);
  } else {
    await s.updateMatch(m.id, { attempts });
    await note(lost, "retry_owner", { attemptsLeft });
  }
  return { passed: false, attemptsLeft };
}

async function verify(m: Match, lost: Item, found: Item) {
  const s = store();
  // 5. Recovery
  const plan = await recoveryPlan(found);
  const code = newHandoffCode();
  await s.updateMatch(m.id, { status: "verified", attempts: m.attempts + 1, handoffCode: code, pickupPlan: plan.plan });
  await s.updateItem(lost.id, { status: "matched" });
  await s.updateItem(found.id, { status: "matched" });
  await s.log("Recovery", "Pickup arranged", `Handoff code issued for ${publicLabel(found)}; pickup plan sent to the verified owner.`, plan.fallback);

  // Other open claims on this found item (or by this owner) are closed.
  const others = [...(await s.listMatchesFor(found.id)), ...(await s.listMatchesFor(lost.id))].filter(
    (x) => x.id !== m.id && x.status === "pending_verification",
  );
  for (const o of new Map(others.map((x) => [x.id, x])).values()) {
    await s.updateMatch(o.id, { status: "closed" });
    if (o.lostId !== lost.id) {
      const otherOwner = await s.getItem(o.lostId);
      if (otherOwner) await note(otherOwner, "closed_owner");
    }
  }

  await note(lost, "verified_owner");
  await note(found, "verified_finder");
  await s.log("Notifier", "Sent pickup details", `Owner has the code and pickup plan; finder knows to check the code.${others.length ? ` Closed ${others.length} other claim(s).` : ""}`);
}

export async function confirmHandoff(matchId: string, finderToken: string, code: string): Promise<boolean> {
  const s = store();
  const m = await s.getMatch(matchId);
  if (!m || m.status !== "verified") return false;
  const found = await s.getItem(m.foundId);
  const lost = await s.getItem(m.lostId);
  if (!found || !lost || found.token !== finderToken) return false;
  if (String(code).trim().toUpperCase() !== m.handoffCode) {
    await s.log("Recovery", "Wrong handoff code", `A code entered for ${publicLabel(found)} didn't match. Item not released.`);
    return false;
  }
  await s.updateMatch(m.id, { status: "returned" });
  await s.updateItem(lost.id, { status: "returned" });
  await s.updateItem(found.id, { status: "returned" });
  await note(lost, "returned");
  await note(found, "returned");
  await s.log("Recovery", "Item returned 🎉", `${publicLabel(found)[0].toUpperCase() + publicLabel(found).slice(1)} was handed back to its owner. Case closed.`);
  return true;
}
