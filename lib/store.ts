import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { newId } from "./codes";
import type { AgentName, Item, ItemKind, ItemStatus, LogEntry, Match, Note } from "./types";

export type NewItem = Omit<Item, "id" | "createdAt">;
export type NewMatch = Omit<Match, "id" | "createdAt">;

/** Everything the app stores. Two implementations: Supabase (production) and memory (local dev/tests). */
export interface Store {
  createItem(i: NewItem): Promise<Item>;
  getItem(id: string): Promise<Item | null>;
  getItemByToken(token: string): Promise<Item | null>;
  listItems(kind?: ItemKind, status?: ItemStatus): Promise<Item[]>;
  updateItem(id: string, patch: Partial<Item>): Promise<void>;
  createMatch(m: NewMatch): Promise<Match>;
  getMatch(id: string): Promise<Match | null>;
  listMatchesFor(itemId: string): Promise<Match[]>;
  updateMatch(id: string, patch: Partial<Match>): Promise<void>;
  addNote(itemId: string, text: string): Promise<void>;
  listNotes(itemId: string): Promise<Note[]>;
  log(agent: AgentName, action: string, detail: string, fallback?: boolean): Promise<void>;
  listLog(limit: number): Promise<LogEntry[]>;
  putPhoto(path: string, bytes: Buffer, mime: string): Promise<void>;
  getPhoto(path: string): Promise<{ bytes: Buffer; mime: string } | null>;
}

const now = () => new Date().toISOString();
const newestFirst = <T extends { createdAt: string }>(a: T, b: T) => b.createdAt.localeCompare(a.createdAt);
const oldestFirst = <T extends { createdAt: string }>(a: T, b: T) => a.createdAt.localeCompare(b.createdAt);

// ---------- memory ----------

type Mem = {
  items: Map<string, Item>;
  matches: Map<string, Match>;
  notes: Note[];
  log: LogEntry[];
  photos: Map<string, { bytes: Buffer; mime: string }>;
};

const g = globalThis as unknown as { __lfdMem?: Mem; __lfdWarned?: boolean };
const mem = (): Mem =>
  (g.__lfdMem ??= { items: new Map(), matches: new Map(), notes: [], log: [], photos: new Map() });

export function resetMemoryStore() {
  g.__lfdMem = undefined;
}

const memoryStore: Store = {
  async createItem(i) {
    const item: Item = { ...i, id: newId(), createdAt: now() };
    mem().items.set(item.id, item);
    return item;
  },
  async getItem(id) {
    return mem().items.get(id) ?? null;
  },
  async getItemByToken(token) {
    return [...mem().items.values()].find((i) => i.token === token) ?? null;
  },
  async listItems(kind, status) {
    return [...mem().items.values()]
      .filter((i) => (!kind || i.kind === kind) && (!status || i.status === status))
      .sort(newestFirst);
  },
  async updateItem(id, patch) {
    const cur = mem().items.get(id);
    if (cur) mem().items.set(id, { ...cur, ...patch, id });
  },
  async createMatch(m) {
    if ([...mem().matches.values()].some((x) => x.lostId === m.lostId && x.foundId === m.foundId)) {
      throw new Error("duplicate key value violates unique constraint (23505)");
    }
    const match: Match = { ...m, id: newId(), createdAt: now() };
    mem().matches.set(match.id, match);
    return match;
  },
  async getMatch(id) {
    return mem().matches.get(id) ?? null;
  },
  async listMatchesFor(itemId) {
    return [...mem().matches.values()]
      .filter((m) => m.lostId === itemId || m.foundId === itemId)
      .sort(newestFirst);
  },
  async updateMatch(id, patch) {
    const cur = mem().matches.get(id);
    if (cur) mem().matches.set(id, { ...cur, ...patch, id });
  },
  async addNote(itemId, text) {
    mem().notes.push({ id: newId(), itemId, text, createdAt: now() });
  },
  async listNotes(itemId) {
    return mem().notes.filter((n) => n.itemId === itemId).sort(oldestFirst);
  },
  async log(agent, action, detail, fallback = false) {
    mem().log.push({ id: newId(), agent, action, detail, fallback, createdAt: now() });
  },
  async listLog(limit) {
    return [...mem().log].sort(newestFirst).slice(0, limit);
  },
  async putPhoto(path, bytes, mime) {
    mem().photos.set(path, { bytes, mime });
  },
  async getPhoto(path) {
    return mem().photos.get(path) ?? null;
  },
};

// ---------- supabase ----------

const BUCKET = "photos";

// Column names in Postgres are snake_case; the app uses camelCase.
const toSnake = (o: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(o)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k.replace(/[A-Z]/g, (c) => "_" + c.toLowerCase()), v]),
  );
const toCamel = <T>(o: Record<string, unknown> | null): T | null =>
  o
    ? (Object.fromEntries(
        Object.entries(o)
          .filter(([, v]) => v !== null)
          .map(([k, v]) => [k.replace(/_([a-z])/g, (_, c) => c.toUpperCase()), v]),
      ) as T)
    : null;

function supabaseStore(db: SupabaseClient): Store {
  const check = <T>(r: { data: T; error: { message: string } | null }) => {
    if (r.error) throw new Error(r.error.message);
    return r.data;
  };
  return {
    async createItem(i) {
      const row = check(await db.from("items").insert(toSnake({ ...i, id: newId() })).select().single());
      return toCamel<Item>(row)!;
    },
    async getItem(id) {
      return toCamel<Item>(check(await db.from("items").select().eq("id", id).maybeSingle()));
    },
    async getItemByToken(token) {
      return toCamel<Item>(check(await db.from("items").select().eq("token", token).maybeSingle()));
    },
    async listItems(kind, status) {
      let q = db.from("items").select().order("created_at", { ascending: false }).limit(500);
      if (kind) q = q.eq("kind", kind);
      if (status) q = q.eq("status", status);
      return (check(await q) ?? []).map((r: Record<string, unknown>) => toCamel<Item>(r)!);
    },
    async updateItem(id, patch) {
      check(await db.from("items").update(toSnake(patch)).eq("id", id));
    },
    async createMatch(m) {
      const row = check(await db.from("matches").insert(toSnake({ ...m, id: newId() })).select().single());
      return toCamel<Match>(row)!;
    },
    async getMatch(id) {
      return toCamel<Match>(check(await db.from("matches").select().eq("id", id).maybeSingle()));
    },
    async listMatchesFor(itemId) {
      const rows = check(
        await db
          .from("matches")
          .select()
          .or(`lost_id.eq.${itemId},found_id.eq.${itemId}`)
          .order("created_at", { ascending: false }),
      );
      return (rows ?? []).map((r: Record<string, unknown>) => toCamel<Match>(r)!);
    },
    async updateMatch(id, patch) {
      check(await db.from("matches").update(toSnake(patch)).eq("id", id));
    },
    async addNote(itemId, text) {
      check(await db.from("notes").insert({ id: newId(), item_id: itemId, text }));
    },
    async listNotes(itemId) {
      const rows = check(await db.from("notes").select().eq("item_id", itemId).order("created_at"));
      return (rows ?? []).map((r: Record<string, unknown>) => toCamel<Note>(r)!);
    },
    async log(agent, action, detail, fallback = false) {
      // Logging must never break the flow.
      const r = await db.from("agent_log").insert({ id: newId(), agent, action, detail, fallback });
      if (r.error) console.error("agent_log insert failed", r.error.message);
    },
    async listLog(limit) {
      const rows = check(await db.from("agent_log").select().order("created_at", { ascending: false }).limit(limit));
      return (rows ?? []).map((r: Record<string, unknown>) => toCamel<LogEntry>(r)!);
    },
    async putPhoto(path, bytes, mime) {
      check(await db.storage.from(BUCKET).upload(path, bytes, { contentType: mime, upsert: true }));
    },
    async getPhoto(path) {
      const r = await db.storage.from(BUCKET).download(path);
      if (r.error || !r.data) return null;
      return { bytes: Buffer.from(await r.data.arrayBuffer()), mime: r.data.type || "image/jpeg" };
    },
  };
}

let cached: Store | null = null;

export function getStore(): Store {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    if (process.env.VERCEL && !g.__lfdWarned) {
      g.__lfdWarned = true;
      console.error("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set: using a temporary in-memory store. Data will be lost.");
    }
    return memoryStore;
  }
  cached ??= supabaseStore(createClient(url, key, { auth: { persistSession: false } }));
  return cached;
}

export const usingSupabase = () => !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
