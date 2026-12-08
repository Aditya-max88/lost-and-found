export type Facts = {
  category: string;
  brand: string;
  colour: string;
  visibleText: string;
  marks: string[];
  summary: string;
};

export type ItemKind = "lost" | "found";
export type ItemStatus = "open" | "matched" | "returned" | "rejected";

export type Item = {
  id: string;
  kind: ItemKind;
  title: string;
  description: string;
  location: string;
  lostFrom?: string;
  lostTo?: string;
  foundAt?: string;
  keptAt?: string;
  reporterName: string;
  contact: string;
  token: string;
  photoPath?: string;
  factsPublic?: Facts;
  factsSecret?: string[];
  status: ItemStatus;
  createdAt: string;
};

export type MatchStatus = "pending_verification" | "verified" | "failed" | "closed" | "returned";

export type ScoreParts = { appearance: number; location: number; time: number };

export type Match = {
  id: string;
  lostId: string;
  foundId: string;
  score: number;
  parts: ScoreParts;
  reasons: string[];
  status: MatchStatus;
  questions: string[];
  attempts: number;
  handoffCode?: string;
  pickupPlan?: string;
  createdAt: string;
};

export type Note = { id: string; itemId: string; text: string; createdAt: string };

export type AgentName = "Intake" | "Matcher" | "Verifier" | "Notifier" | "Recovery" | "Orchestrator";

export type LogEntry = {
  id: string;
  agent: AgentName;
  action: string;
  detail: string;
  fallback: boolean;
  createdAt: string;
};
