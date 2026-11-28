import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getDb } from "./db";
import { AppError, ValidationError } from "./errors";

export const SESSION_COOKIE_NAME = "bt_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type AgeGroup = "adult_18_plus" | "minor_restricted";
export type UserRole = "member" | "moderator";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  ageGroup: AgeGroup;
  verified: boolean;
  communityCode: string | null;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(":");
  if (!salt || !expectedHex) return false;
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function createSessionForUser(userId: string): {
  token: string;
  expiresAt: string;
} {
  const db = getDb();
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashSessionToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();

  db.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), userId, tokenHash, expiresAt, now.toISOString());

  return { token, expiresAt };
}

export function getUserBySessionToken(token: string | undefined): AuthUser | null {
  if (!token) return null;
  const db = getDb();
  const tokenHash = hashSessionToken(token);
  const row = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, u.age_group, u.verified, u.community_code, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as
    | {
        id: string;
        name: string;
        email: string;
        role: UserRole;
        age_group: AgeGroup;
        verified: number;
        community_code: string | null;
        expires_at: string;
      }
    | undefined;

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
    return null;
  }

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    ageGroup: row.age_group,
    verified: Boolean(row.verified),
    communityCode: row.community_code,
  };
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return getUserBySessionToken(token);
}

export async function requireAuthenticatedUser(): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new AppError("Authentication required. Please sign in.", 401);
  }
  return user;
}

export function assertEligibleForSharedTravel(user: AuthUser): void {
  if (user.ageGroup !== "adult_18_plus") {
    throw new ValidationError(
      "Age restriction",
      "Shared travel coordination is restricted to verified adult (18+) accounts for community safety."
    );
  }
  if (!user.verified) {
    throw new ValidationError(
      "Verification required",
      "Only verified community accounts can coordinate shared travel."
    );
  }
}

export function roundApproxCoordinate(value: number): number {
  return Math.round(value * 100) / 100;
}
