import { createHash, randomBytes } from "node:crypto";

/** 128-bit CSPRNG token, base64url (22 chars). Requirement 15.1. */
export function newCardToken(): string {
  return randomBytes(16).toString("base64url");
}

export function newSecret(): string {
  return randomBytes(24).toString("base64url");
}

export const TOKEN_RE = /^[A-Za-z0-9_-]{22}$/;

export function isWellFormedToken(t: string): boolean {
  return TOKEN_RE.test(t);
}

export function sha256(s: string): string {
  return createHash("sha256").update(s).digest("hex");
}

/** Salted hash for client addresses and recipient emails, never stored raw. */
export function saltedHash(kind: string, value: string): string {
  const salt = process.env.HASH_SALT?.trim();
  if (!salt && process.env.NODE_ENV === "production" && process.env.VERCEL) throw new Error("HASH_SALT is required in production.");
  return sha256(`${kind}:${salt || "wish-and-dread-local-salt"}:${value.trim().toLowerCase()}`);
}
