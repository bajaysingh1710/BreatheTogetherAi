import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { getCurrentUser, requireAuthenticatedUser } from "@/lib/auth";
import {
  calculateTransparentImpact,
  IMPACT_METHODOLOGY_ASSUMPTIONS,
} from "@/lib/impact-calculator";
import { isAppError, ValidationError } from "@/lib/errors";

const LogImpactSchema = z.object({
  activityType: z.enum([
    "cleanup_drive",
    "tree_planting",
    "coordinated_shopping",
    "shared_travel",
    "awareness_event",
  ]),
  title: z.string().trim().min(4).max(120),
  participantsCount: z.number().int().min(1).max(200),
  distanceKm: z.number().min(0).max(500).default(0),
  postId: z.string().optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  const db = getDb();

  const communityTotals = db
    .prepare(
      `SELECT
         COUNT(*) as total_activities,
         COALESCE(SUM(participants_count), 0) as total_participants,
         COALESCE(SUM(co2_avoided_kg), 0) as total_co2_kg,
         COALESCE(SUM(fuel_saved_liters), 0) as total_fuel_liters,
         COALESCE(SUM(trips_avoided), 0) as total_trips_avoided
       FROM impact_logs`
    )
    .get() as Record<string, number>;

  const individualTotals = user
    ? (db
        .prepare(
          `SELECT
             COUNT(*) as total_activities,
             COALESCE(SUM(co2_avoided_kg), 0) as total_co2_kg,
             COALESCE(SUM(fuel_saved_liters), 0) as total_fuel_liters,
             COALESCE(SUM(trips_avoided), 0) as total_trips_avoided
           FROM impact_logs
           WHERE user_id = ?`
        )
        .get(user.id) as Record<string, number>)
    : null;

  const recentLogs = db
    .prepare(
      `SELECT id, activity_type, title, participants_count, distance_km,
              co2_avoided_kg, fuel_saved_liters, trips_avoided, formula_summary, created_at
       FROM impact_logs
       ORDER BY created_at DESC
       LIMIT 20`
    )
    .all();

  return NextResponse.json({
    individual: individualTotals,
    community: communityTotals,
    recentLogs,
    assumptions: IMPACT_METHODOLOGY_ASSUMPTIONS,
  });
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuthenticatedUser();
    const body = await req.json();
    const parsed = LogImpactSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(
        "Invalid impact activity",
        parsed.error.issues[0]?.message ?? "Validation failed"
      );
    }

    const { activityType, title, participantsCount, distanceKm, postId } =
      parsed.data;

    const calc = calculateTransparentImpact({
      activityType,
      participantsCount,
      distanceKm,
    });

    const db = getDb();
    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO impact_logs (
        id, user_id, post_id, activity_type, title, participants_count,
        distance_km, co2_avoided_kg, fuel_saved_liters, trips_avoided, formula_summary, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      user.id,
      postId ?? null,
      activityType,
      title,
      participantsCount,
      distanceKm,
      calc.co2AvoidedKg,
      calc.fuelSavedLiters,
      calc.tripsAvoided,
      calc.formulaSummary,
      nowIso
    );

    if (postId) {
      db.prepare(
        "UPDATE community_posts SET status = 'completed' WHERE id = ? AND user_id = ?"
      ).run(postId, user.id);
    }

    return NextResponse.json({ id, ...calc }, { status: 201 });
  } catch (err) {
    if (isAppError(err)) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Failed to log environmental impact" },
      { status: 500 }
    );
  }
}
