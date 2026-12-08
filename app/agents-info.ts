// Shared display info for the five agents (names, colours, one-line jobs).
export const AGENTS = [
  { name: "Intake", colour: "#6366f1", icon: "🔍", job: "Reads the photo and description, extracts brand, colour and marks, and hides private details." },
  { name: "Matcher", colour: "#0ea5e9", icon: "🧩", job: "Scores every candidate on appearance (50%), location (25%) and time (25%)." },
  { name: "Verifier", colour: "#f59e0b", icon: "🛡️", job: "Asks questions only the real owner can answer, then grades them." },
  { name: "Notifier", colour: "#ec4899", icon: "🔔", job: "Keeps owner and finder updated on their private tracking pages." },
  { name: "Recovery", colour: "#10b981", icon: "🤝", job: "Plans the pickup and issues a one-time handoff code." },
] as const;

export const agentColour = (name: string) =>
  AGENTS.find((a) => a.name === name)?.colour ?? "#64748b";
export const agentIcon = (name: string) => AGENTS.find((a) => a.name === name)?.icon ?? "⚙️";

export const timeAgo = (iso: string) => {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  const d = new Date(iso);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) });
};
