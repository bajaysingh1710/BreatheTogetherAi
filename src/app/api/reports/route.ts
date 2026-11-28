import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import {
  getCurrentUser,
  requireAuthenticatedUser,
  roundApproxCoordinate,
} from "@/lib/auth";
import {
  AppError,
  isAppError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import { logError } from "@/lib/logger";

const CreateReportSchema = z.object({
  reportType: z.enum([
    "smoke",
    "dust",
    "open_burning",
    "unusual_pollution",
    "poor_visibility",
  ]),
  severity: z.enum(["low", "moderate", "high"]),
  description: z.string().trim().min(8).max(400),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  areaName: z.string().trim().min(2).max(100),
  expiryHours: z.number().int().min(1).max(48).default(6),
});

const FlagReportSchema = z.object({
  reportId: z.string().min(1),
  reason: z.string().trim().min(4).max(200),
});

export async function GET() {
  const user = await getCurrentUser();
  const db = getDb();
  const nowIso = new Date().toISOString();
  const rows = db
    .prepare(
      `SELECT id, user_id, author_name, report_type, severity, description,
              approx_lat, approx_lng, area_name, status, flag_count, expires_at, created_at
       FROM community_reports
       WHERE status = 'active' AND expires_at > ?
       ORDER BY created_at DESC
       LIMIT 50`
    )
    .all(nowIso) as Array<Record<string, unknown>>;

  const reports = rows.map(({ user_id, ...rest }) => ({
    ...rest,
    is_owner: Boolean(user && user.id === String(user_id)),
    can_moderate: Boolean(user && user.role === "moderator"),
  }));

  return NextResponse.json({
    observationType: "Community Observation (Not Official Sensor Data)",
    reports,
  });
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuthenticatedUser();
    const body = await req.json();
    const parsed = CreateReportSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(
        "Invalid report details",
        parsed.error.issues[0]?.message ?? "Validation failed"
      );
    }

    const { reportType, severity, description, lat, lng, areaName, expiryHours } =
      parsed.data;

    const db = getDb();
    const id = crypto.randomUUID();
    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + expiryHours * 60 * 60 * 1000
    ).toISOString();

    const approxLat = roundApproxCoordinate(lat);
    const approxLng = roundApproxCoordinate(lng);

    db.prepare(
      `INSERT INTO community_reports (
        id, user_id, author_name, report_type, severity, description,
        approx_lat, approx_lng, area_name, status, expires_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`
    ).run(
      id,
      user.id,
      user.name,
      reportType,
      severity,
      description,
      approxLat,
      approxLng,
      `${areaName} (~1km radius)`,
      expiresAt,
      now.toISOString()
    );

    return NextResponse.json(
      {
        id,
        observationType: "Community Observation",
        expiresAt,
      },
      { status: 201 }
    );
  } catch (err) {
    if (isAppError(err)) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    logError("Failed to create community observation", {
      error: err instanceof Error ? err.message : "unknown",
    });
    return NextResponse.json(
      { error: "Failed to submit community observation" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireAuthenticatedUser();
    const body = await req.json();
    const parsed = FlagReportSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError("Invalid flag request", "Reason required");
    }

    const db = getDb();
    const existing = db
      .prepare("SELECT id, flag_count FROM community_reports WHERE id = ?")
      .get(parsed.data.reportId) as { id: string; flag_count: number } | undefined;

    if (!existing) {
      throw new NotFoundError("Report not found");
    }

    try {
      db.prepare(
        `INSERT INTO content_flags (id, target_type, target_id, reporter_user_id, reason, created_at)
         VALUES (?, 'report', ?, ?, ?, ?)`
      ).run(
        crypto.randomUUID(),
        existing.id,
        user.id,
        parsed.data.reason,
        new Date().toISOString()
      );
    } catch {
      throw new ValidationError("Already flagged", "You already flagged this report.");
    }

    const newCount = existing.flag_count + 1;
    const newStatus = newCount >= 3 ? "flagged" : "active";
    db.prepare(
      "UPDATE community_reports SET flag_count = ?, status = ? WHERE id = ?"
    ).run(newCount, newStatus, existing.id);

    return NextResponse.json({ flagged: true, status: newStatus });
  } catch (err) {
    if (isAppError(err)) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    logError("Failed to flag community observation", {
      error: err instanceof Error ? err.message : "unknown",
    });
    return NextResponse.json({ error: "Failed to flag report" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireAuthenticatedUser();
    const id = req.nextUrl.searchParams.get("id");
    if (!id) {
      throw new ValidationError("Missing id", "Report id query param required");
    }

    const db = getDb();
    const existing = db
      .prepare("SELECT id, user_id FROM community_reports WHERE id = ?")
      .get(id) as { id: string; user_id: string } | undefined;

    if (!existing) {
      throw new NotFoundError("Report not found");
    }
    if (existing.user_id !== user.id && user.role !== "moderator") {
      throw new AppError("Only the author or a moderator can delete this report.", 403);
    }

    db.prepare("DELETE FROM community_reports WHERE id = ?").run(id);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    if (isAppError(err)) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    logError("Failed to delete community observation", {
      error: err instanceof Error ? err.message : "unknown",
    });
    return NextResponse.json({ error: "Failed to delete report" }, { status: 500 });
  }
}
