import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import {
  assertEligibleForSharedTravel,
  getCurrentUser,
  requireAuthenticatedUser,
  roundApproxCoordinate,
} from "@/lib/auth";
import { isAppError, ValidationError } from "@/lib/errors";

const CreatePostSchema = z.object({
  category: z.enum([
    "environmental_activity",
    "request_offer",
    "community_event",
    "shared_travel",
  ]),
  title: z.string().trim().min(5).max(120),
  description: z.string().trim().min(10).max(600),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  areaName: z.string().trim().min(2).max(100),
  scheduledAt: z.string().optional(),
  expiryHours: z.number().int().min(1).max(168).default(72),
  imageDataUrl: z
    .string()
    .max(450_000, "Image too large (max ~300KB)")
    .regex(/^data:image\/(png|jpeg|webp);base64,/, "Invalid image format")
    .optional(),
});

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  const category = req.nextUrl.searchParams.get("category");
  const db = getDb();
  const nowIso = new Date().toISOString();

  const rows = category
    ? db
        .prepare(
          `SELECT p.*,
                  (SELECT COUNT(*) FROM community_interests ci WHERE ci.post_id = p.id) as interest_count
           FROM community_posts p
           WHERE p.status IN ('active', 'completed') AND p.expires_at > ? AND p.category = ?
           ORDER BY p.created_at DESC
           LIMIT 60`
        )
        .all(nowIso, category)
    : db
        .prepare(
          `SELECT p.*,
                  (SELECT COUNT(*) FROM community_interests ci WHERE ci.post_id = p.id) as interest_count
           FROM community_posts p
           WHERE p.status IN ('active', 'completed') AND p.expires_at > ?
           ORDER BY p.created_at DESC
           LIMIT 60`
        )
        .all(nowIso);

  const userInterests = user
    ? new Set(
        (
          db
            .prepare("SELECT post_id FROM community_interests WHERE user_id = ?")
            .all(user.id) as Array<{ post_id: string }>
        ).map((r) => r.post_id)
      )
    : new Set<string>();

  const posts = (rows as Array<Record<string, unknown>>).map(
    ({ user_id, ...rest }) => ({
      ...rest,
      is_owner: Boolean(user && user.id === String(user_id)),
      can_moderate: Boolean(user && user.role === "moderator"),
      author_verified: Boolean(rest.author_verified),
      user_interested: userInterests.has(String(rest.id)),
    })
  );

  return NextResponse.json({ posts });
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuthenticatedUser();
    const body = await req.json();
    const parsed = CreatePostSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(
        "Invalid community post",
        parsed.error.issues[0]?.message ?? "Validation failed"
      );
    }

    const data = parsed.data;
    if (data.category === "shared_travel") {
      assertEligibleForSharedTravel(user);
    }

    const db = getDb();
    const id = crypto.randomUUID();
    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + data.expiryHours * 60 * 60 * 1000
    ).toISOString();

    const approxLat = roundApproxCoordinate(data.lat);
    const approxLng = roundApproxCoordinate(data.lng);

    db.prepare(
      `INSERT INTO community_posts (
        id, user_id, author_name, author_verified, category, title, description,
        approx_lat, approx_lng, area_name, image_data_url, scheduled_at, expires_at, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`
    ).run(
      id,
      user.id,
      user.name,
      user.verified ? 1 : 0,
      data.category,
      data.title,
      data.description,
      approxLat,
      approxLng,
      `${data.areaName} (~1km radius)`,
      data.imageDataUrl ?? null,
      data.scheduledAt ?? null,
      expiresAt,
      now.toISOString()
    );

    return NextResponse.json({ id, expiresAt }, { status: 201 });
  } catch (err) {
    if (isAppError(err)) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Failed to create community post" },
      { status: 500 }
    );
  }
}
