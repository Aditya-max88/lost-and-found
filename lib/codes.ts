import { randomBytes, randomInt } from "node:crypto";

// No 0/O or 1/I, so codes read out loud at a desk can't be confused.
const HANDOFF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function newHandoffCode(): string {
  let code = "";
  for (let i = 0; i < 6; i++) code += HANDOFF_ALPHABET[randomInt(HANDOFF_ALPHABET.length)];
  return code;
}

/** Secret for a reporter's private tracking link. */
export function newToken(): string {
  return randomBytes(18).toString("base64url");
}

export function newId(): string {
  return randomBytes(9).toString("base64url");
}
