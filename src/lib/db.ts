import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { logInfo, logWarn } from "./logger";

let dbInstance: DatabaseSync | null = null;
let resolvedStorageMode: "local-disk" | "ephemeral-tmp" | "custom" = "local-disk";

export function getDbStorageMode(): string {
  return resolvedStorageMode;
}

function resolveWritableDbPath(): string {
  if (process.env.DATABASE_PATH?.trim()) {
    resolvedStorageMode = "custom";
    return process.env.DATABASE_PATH.trim();
  }

  const preferredDir = path.join(process.cwd(), "data");
  const isServerless = Boolean(process.env.VERCEL || process.env.K_SERVICE);

  if (!isServerless) {
    try {
      fs.mkdirSync(preferredDir, { recursive: true });
      fs.accessSync(preferredDir, fs.constants.W_OK);
      resolvedStorageMode = "local-disk";
      return path.join(preferredDir, "breathe-together.db");
    } catch {
      // Fall through to tmpdir if project directory is read-only
    }
  }

  resolvedStorageMode = "ephemeral-tmp";
  logWarn("Using ephemeral /tmp SQLite storage (configure DATABASE_PATH or Postgres for persistent serverless storage)");
  return path.join(os.tmpdir(), "breathe-together.db");
}

function hashPasswordSync(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function getDb(customPath?: string): DatabaseSync {
  if (dbInstance && !customPath) {
    return dbInstance;
  }

  const dbPath = customPath ?? resolveWritableDbPath();

  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA foreign_keys = ON;");
  try {
    db.exec("PRAGMA journal_mode = WAL;");
  } catch {
    // WAL may not be supported on some ephemeral/network filesystems
  }

  const migrationPath = path.join(
    process.cwd(),
    "db",
    "migrations",
    "001_init.sql"
  );
  const schemaSql = fs.readFileSync(migrationPath, "utf8");
  db.exec(schemaSql);

  seedInitialData(db);

  if (!customPath) {
    dbInstance = db;
  }
  return db;
}

function seedInitialData(db: DatabaseSync): void {
  const userCountRow = db
    .prepare("SELECT COUNT(*) as count FROM users")
    .get() as { count: number };

  if (userCountRow.count > 0) {
    return;
  }

  const now = new Date();
  const inThreeDays = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000).toISOString();
  const inSixHours = new Date(now.getTime() + 6 * 60 * 60 * 1000).toISOString();
  const nowIso = now.toISOString();

  const demoUserId = "user-demo-verified";
  const communityLeadId = "user-community-lead";

  const insertUser = db.prepare(
    `INSERT INTO users (id, name, email, password_hash, role, age_group, verified, community_code, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  insertUser.run(
    demoUserId,
    "Aarav Sharma (Verified Demo)",
    "demo@breathetogether.local",
    hashPasswordSync("BreatheDemo2026!"),
    "member",
    "adult_18_plus",
    1,
    "DELHI-CENTRAL",
    nowIso
  );

  insertUser.run(
    communityLeadId,
    "Meera Nair (Community Lead)",
    "lead@breathetogether.local",
    hashPasswordSync("CommunityLead2026!"),
    "moderator",
    "adult_18_plus",
    1,
    "DELHI-CENTRAL",
    nowIso
  );

  const insertPost = db.prepare(
    `INSERT INTO community_posts (
      id, user_id, author_name, author_verified, category, title, description,
      approx_lat, approx_lng, area_name, scheduled_at, expires_at, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`
  );

  insertPost.run(
    "post-sample-cleanup",
    communityLeadId,
    "Meera Nair (Community Lead)",
    1,
    "environmental_activity",
    "[Sample] Lodhi Gardens Morning Cleanup & Sapling Care",
    "Community-led park cleanup and native sapling watering. Masks and gloves provided. Supervised public meetup.",
    28.59,
    77.22,
    "Lodhi Road (~1km radius)",
    inThreeDays,
    inThreeDays,
    nowIso
  );

  insertPost.run(
    "post-sample-grocery",
    demoUserId,
    "Aarav Sharma (Verified Demo)",
    1,
    "request_offer",
    "[Sample] Shared Grocery Run to Khan Market",
    "Heading to pick up fresh produce and N95 masks at 5 PM. Happy to combine 2-3 nearby neighborhood lists to save trips.",
    28.60,
    77.23,
    "Khan Market (~1km radius)",
    inSixHours,
    inThreeDays,
    nowIso
  );

  insertPost.run(
    "post-sample-travel",
    communityLeadId,
    "Meera Nair (Community Lead)",
    1,
    "shared_travel",
    "[Sample] Verified Metro + Walk Group to North Campus",
    "Coordinating a morning public transit group from Rajiv Chowk Metro to Vishwavidyalaya. Verified adult members only.",
    28.63,
    77.22,
    "Connaught Place (~1km radius)",
    inThreeDays,
    inThreeDays,
    nowIso
  );

  const insertReport = db.prepare(
    `INSERT INTO community_reports (
      id, user_id, author_name, report_type, severity, description,
      approx_lat, approx_lng, area_name, status, expires_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`
  );

  insertReport.run(
    "report-sample-fog",
    communityLeadId,
    "Meera Nair (Community Lead)",
    "poor_visibility",
    "moderate",
    "[Sample Observation] Patchy morning mist along Ring Road stretch; headlights recommended.",
    28.61,
    77.24,
    "ITO / Ring Road (~1km radius)",
    inSixHours,
    nowIso
  );

  logInfo("Initialized SQLite database with sample community records", {
    dbPath: db === dbInstance ? "default" : "custom",
  });
}
