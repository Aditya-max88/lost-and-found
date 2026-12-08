import { LOCATIONS } from "./campus";
import { newToken } from "./codes";
import { FlowError } from "./orchestrator";
import { getStore, usingSupabase } from "./store";
import { MAX_ATTEMPTS } from "./agents/verifier";
import { sniffImage } from "./security";
import type { Item, ItemKind, Match, MatchStatus, Note } from "./types";

const MAX_PHOTO_BYTES = 6 * 1024 * 1024;

const LABELS: Record<string, string> = {
  title: "what the item is", description: "the description", location: "the place", reporterName: "your name",
  contact: "your phone or email", lostFrom: "when you lost it", lostTo: "the end time", foundAt: "when you found it",
  keptAt: "where it is now",
};
const label = (k: string) => LABELS[k] ?? k;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const str = (f: FormData, k: string, max: number, required = true): string => {
  const v = String(f.get(k) ?? "").trim();
  if (required && !v) throw new FlowError(`Please fill in ${label(k)}.`, 400);
  if (v.length > max) throw new FlowError(`${cap(label(k))} is too long (max ${max} characters).`, 400);
  return v;
};
export const MAX_AGE_DAYS = 60;
const isoOrThrow = (v: string, k: string) => {
  const t = Date.parse(v);
  if (Number.isNaN(t)) throw new FlowError(`Please enter a valid date and time for ${label(k)}.`, 400);
  if (t > Date.now() + 3600e3) throw new FlowError(`${cap(label(k))} can't be in the future.`, 400);
  if (t < Date.now() - MAX_AGE_DAYS * 86400e3)
    throw new FlowError(`Please check the date for ${label(k)}: reports must be from the last ${MAX_AGE_DAYS} days.`, 400);
  return new Date(t).toISOString();
};

/** Validate a report form, save the item (and photo). Matching runs separately via processNewItem. */
export async function createReport(f: FormData): Promise<{ id: string; token: string }> {
  const kind = String(f.get("kind")) as ItemKind;
  if (kind !== "lost" && kind !== "found") throw new FlowError("Please choose lost or found.", 400);
  const location = str(f, "location", 40);
  if (!(LOCATIONS as readonly string[]).includes(location)) throw new FlowError("Please pick a campus place from the list.", 400);

  const base = {
    kind,
    title: str(f, "title", 80),
    description: str(f, "description", 1000, false),
    location,
    reporterName: str(f, "reporterName", 60),
    contact: str(f, "contact", 80),
    token: newToken(),
    status: "open" as const,
  };

  const extra: Partial<Item> =
    kind === "lost"
      ? {
          lostFrom: isoOrThrow(str(f, "lostFrom", 40), "lostFrom"),
          lostTo: f.get("lostTo") ? isoOrThrow(str(f, "lostTo", 40), "lostTo") : undefined,
        }
      : { foundAt: isoOrThrow(str(f, "foundAt", 40), "foundAt"), keptAt: str(f, "keptAt", 120, false) || undefined };
  if (extra.lostTo && extra.lostFrom && extra.lostTo < extra.lostFrom) {
    [extra.lostFrom, extra.lostTo] = [extra.lostTo, extra.lostFrom];
  }

  const photo = f.get("photo");
  const hasPhoto = photo instanceof File && photo.size > 0;
  if (kind === "found" && !hasPhoto) throw new FlowError("A photo is required for found items", 400);
  if (hasPhoto) {
    if (!photo.type.startsWith("image/")) throw new FlowError("The photo must be an image", 400);
    if (photo.size > MAX_PHOTO_BYTES) throw new FlowError("The photo is too large", 400);
  }

  const s = getStore();
  let photoPath: string | undefined;
  if (hasPhoto) {
    const bytes = Buffer.from(await photo.arrayBuffer());
    // Trust the file's real bytes, not the browser's label: only genuine images are stored.
    const type = sniffImage(bytes);
    if (!type) throw new FlowError("The photo must be a JPEG, PNG, WebP or GIF image", 400);
    photoPath = `${kind}/${newToken()}.${type.ext}`;
    await s.putPhoto(photoPath, bytes, type.mime);
  }
  const item = await s.createItem({ ...base, ...extra, photoPath });
  return { id: item.id, token: item.token };
}

export type BoardEntry = {
  id: string;
  kind: ItemKind;
  title: string;
  category: string;
  colour: string;
  location: string;
  when: string;
  status: Item["status"];
};

/** Public list. Found items show only category/colour/area; nothing private ever leaves here. */
export async function publicBoard(): Promise<BoardEntry[]> {
  const items = (await getStore().listItems()).filter((i) => i.status === "open" || i.status === "matched").slice(0, 100);
  return items.map((i) => {
    const category = i.factsPublic?.category ?? "being analysed…";
    return {
      id: i.id,
      kind: i.kind,
      title: i.kind === "lost" ? i.title : i.factsPublic && category !== "other" ? `Found ${category}` : "Found item",
      category,
      colour: i.factsPublic?.colour ?? "",
      location: i.location,
      when: (i.kind === "lost" ? i.lostFrom : i.foundAt) ?? i.createdAt,
      status: i.status,
    };
  });
}

export type TrackMatch = {
  id: string;
  status: MatchStatus;
  score: number;
  reasons: string[];
  questions?: string[];
  attemptsLeft?: number;
  handoffCode?: string;
  pickupPlan?: string;
  otherItemId?: string;
  otherTitle?: string;
  canSeePhoto?: boolean;
};

export type TrackView = {
  role: "owner" | "finder";
  item: Omit<Item, "token" | "contact" | "factsSecret" | "photoPath"> & { hasPhoto: boolean };
  notes: Note[];
  matches: TrackMatch[];
};

/** Everything the holder of a tracking link may see, and nothing more. */
export async function trackView(token: string): Promise<TrackView> {
  const s = getStore();
  const item = await s.getItemByToken(token);
  if (!item) throw new FlowError("Tracking link not found", 404);
  const role = item.kind === "lost" ? "owner" : "finder";
  const matches = await s.listMatchesFor(item.id);

  const view = async (m: Match): Promise<TrackMatch> => {
    const otherId = role === "owner" ? m.foundId : m.lostId;
    const other = await s.getItem(otherId);
    const base: TrackMatch = { id: m.id, status: m.status, score: m.score, reasons: m.reasons };
    if (role === "owner") {
      const unlocked = m.status === "verified" || m.status === "returned";
      return {
        ...base,
        questions: m.status === "pending_verification" ? m.questions : undefined,
        attemptsLeft: MAX_ATTEMPTS - m.attempts,
        handoffCode: unlocked ? m.handoffCode : undefined,
        pickupPlan: unlocked ? m.pickupPlan : undefined,
        otherItemId: unlocked ? otherId : undefined,
        otherTitle: unlocked ? other?.title : `Found ${other?.factsPublic?.category ?? "item"}`,
        canSeePhoto: unlocked && !!other?.photoPath,
      };
    }
    return { ...base, otherTitle: other?.title };
  };

  const { token: _t, contact: _c, factsSecret: _s, photoPath, ...safe } = item;
  return {
    role,
    item: { ...safe, hasPhoto: !!photoPath },
    notes: await s.listNotes(item.id),
    matches: await Promise.all(matches.map(view)),
  };
}

/** A found item's photo is private: only its finder, or an owner who passed verification. */
export async function photoFor(itemId: string, token: string): Promise<{ bytes: Buffer; mime: string }> {
  const s = getStore();
  const item = await s.getItem(itemId);
  if (!item?.photoPath) throw new FlowError("No photo", 404);
  let allowed = item.token === token;
  if (!allowed && item.kind === "found") {
    const requester = await s.getItemByToken(token);
    if (requester?.kind === "lost") {
      const ms = await s.listMatchesFor(item.id);
      allowed = ms.some((m) => m.lostId === requester.id && (m.status === "verified" || m.status === "returned"));
    }
  }
  if (!allowed) throw new FlowError("Not allowed", 403);
  const p = await s.getPhoto(item.photoPath);
  if (!p) throw new FlowError("No photo", 404);
  return p;
}

export async function stats() {
  const items = await getStore().listItems();
  return {
    openLost: items.filter((i) => i.kind === "lost" && i.status === "open").length,
    openFound: items.filter((i) => i.kind === "found" && i.status === "open").length,
    returned: items.filter((i) => i.kind === "lost" && i.status === "returned").length,
    db: usingSupabase(),
  };
}
