import crypto from "node:crypto";
import { getDb } from "./db";
import { logWarn } from "./logger";

const CACHE_TTL_MS = 15 * 60 * 1000;

export function hashCacheInput(input: Record<string, unknown>): string {
  const normalized = JSON.stringify(input, Object.keys(input).sort())
    .toLowerCase()
    .replace(/\s+/g, " ");
  return crypto
    .createHash("sha256")
    .update(normalized)
    .digest("hex")
    .slice(0, 24);
}

export function getCachedResponse<T>(cacheKey: string): T | null {
  try {
    const db = getDb();
    const row = db
      .prepare("SELECT response_json, created_at FROM ai_cache WHERE cache_key = ?")
      .get(cacheKey) as { response_json: string; created_at: string } | undefined;

    if (!row) return null;
    if (Date.now() - new Date(row.created_at).getTime() > CACHE_TTL_MS) {
      db.prepare("DELETE FROM ai_cache WHERE cache_key = ?").run(cacheKey);
      return null;
    }
    return JSON.parse(row.response_json) as T;
  } catch (err) {
    logWarn("Cache read failed", {
      error: err instanceof Error ? err.message : "unknown",
    });
    return null;
  }
}

export function setCachedResponse(cacheKey: string, value: unknown): void {
  try {
    const db = getDb();
    db.prepare(
      `INSERT OR REPLACE INTO ai_cache (cache_key, response_json, created_at)
       VALUES (?, ?, ?)`
    ).run(cacheKey, JSON.stringify(value), new Date().toISOString());
  } catch (err) {
    logWarn("Cache write failed", {
      error: err instanceof Error ? err.message : "unknown",
    });
  }
}
