export type NoteKind =
  | "received_lost"
  | "received_found"
  | "match_owner"
  | "match_finder"
  | "verified_owner"
  | "verified_finder"
  | "failed_owner"
  | "failed_finder"
  | "retry_owner"
  | "closed_owner"
  | "returned";

export type NoteCtx = { itemTitle: string; score?: number; attemptsLeft?: number; code?: string };

/**
 * The Notifier Agent writes the messages people see on their tracking page.
 * It uses fixed templates on purpose: messages must be instant and never fail,
 * and it saves the AI quota for analysis, matching and verification.
 */
export async function notifyText(kind: NoteKind, c: NoteCtx): Promise<string> {
  const t = `"${c.itemTitle}"`;
  switch (kind) {
    case "received_lost":
      return `We got your report for ${t}. Our agents are checking every found item now and will keep watching new ones.`;
    case "received_found":
      return `Thank you for reporting ${t}! Our agents are looking for its owner. Its photo and details stay private.`;
    case "match_owner":
      return `Possible match for ${t} (${c.score}% confidence). Answer 3 quick questions below to prove it's yours.`;
    case "match_finder":
      return `A possible owner for ${t} was found (${c.score}% match). We're verifying them before anything is handed over.`;
    case "verified_owner":
      return `Verified! ${t} is yours. Pickup details and your handoff code are below. Show the code when you collect it.`;
    case "verified_finder":
      return `The owner of ${t} passed verification. When they come to collect it, ask for their 6-character handoff code and enter it below.`;
    case "retry_owner":
      return `Some answers for ${t} didn't match. You have ${c.attemptsLeft} attempt left.`;
    case "failed_owner":
      return `Your answers for ${t} didn't match the item's details, so this claim was closed. If you think this is wrong, contact the campus Lost & Found desk.`;
    case "failed_finder":
      return `A claim on ${t} failed verification and was rejected. We'll keep looking for the real owner.`;
    case "closed_owner":
      return `The item we matched to ${t} turned out to belong to someone else. We'll keep watching for new found items.`;
    case "returned":
      return `${t} has been handed over. Case closed, thanks for using Lost & Found Detective!`;
  }
}
