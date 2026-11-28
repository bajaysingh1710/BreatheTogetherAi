import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import {
  assertEligibleForSharedTravel,
  requireAuthenticatedUser,
} from "@/lib/auth";
import {
  AppError,
  isAppError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";

const PatchPostSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("interest"),
    note: z.string().trim().max(200).optional(),
  }),
  z.object({
    action: z.literal("flag"),
    reason: z.string().trim().min(4).max(200),
  }),
  z.object({
    action: z.literal("update"),
    title: z.string().trim().min(5).max(120).optional(),
    description: z.string().trim().min(10).max(600).optional(),
    status: z.enum(["active", "completed"]).optional(),
  }),
]);

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuthenticatedUser();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = PatchPostSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(
        "Invalid update request",
        parsed.error.issues[0]?.message ?? "Validation failed"
      );
    }

    const db = getDb();
    const post = db
      .prepare("SELECT * FROM community_posts WHERE id = ?")
      .get(id) as
      | {
          id: string;
          user_id: string;
          category: string;
          flag_count: number;
          title: string;
          description: string;
          status: string;
        }
      | undefined;

    if (!post) {
      throw new NotFoundError("Community post not found");
    }

    if (parsed.data.action === "interest") {
      if (post.category === "shared_travel") {
        assertEligibleForSharedTravel(user);
      }
      const existing = db
        .prepare(
          "SELECT id FROM community_interests WHERE post_id = ? AND user_id = ?"
        )
        .get(id, user.id) as { id: string } | undefined;

      if (existing) {
        db.prepare("DELETE FROM community_interests WHERE id = ?").run(
          existing.id
        );
        return NextResponse.json({ interested: false });
      }

      db.prepare(
        `INSERT INTO community_interests (id, post_id, user_id, user_name, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        crypto.randomUUID(),
        id,
        user.id,
        user.name,
        parsed.data.note ?? null,
        new Date().toISOString()
      );
      return NextResponse.json({ interested: true });
    }

    if (parsed.data.action === "flag") {
      try {
        db.prepare(
          `INSERT INTO content_flags (id, target_type, target_id, reporter_user_id, reason, created_at)
           VALUES (?, 'post', ?, ?, ?, ?)`
        ).run(
          crypto.randomUUID(),
          id,
          user.id,
          parsed.data.reason,
          new Date().toISOString()
        );
      } catch {
        throw new ValidationError(
          "Already reported",
          "You have already reported this post."
        );
      }
      const newCount = post.flag_count + 1;
      const newStatus = newCount >= 3 ? "flagged" : post.status;
      db.prepare(
        "UPDATE community_posts SET flag_count = ?, status = ? WHERE id = ?"
      ).run(newCount, newStatus, id);

      return NextResponse.json({ flagged: true, status: newStatus });
    }

    // Update own post
    if (post.user_id !== user.id && user.role !== "moderator") {
      throw new AppError("Only the post author can edit this post.", 403);
    }

    db.prepare(
      `UPDATE community_posts
       SET title = ?, description = ?, status = ?
       WHERE id = ?`
    ).run(
      parsed.data.title ?? post.title,
      parsed.data.description ?? post.description,
      parsed.data.status ?? post.status,
      id
    );

    return NextResponse.json({ updated: true });
  } catch (err) {
    if (isAppError(err)) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Failed to update post" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuthenticatedUser();
    const { id } = await context.params;
    const db = getDb();

    const post = db
      .prepare("SELECT id, user_id FROM community_posts WHERE id = ?")
      .get(id) as { id: string; user_id: string } | undefined;

    if (!post) {
      throw new NotFoundError("Community post not found");
    }
    if (post.user_id !== user.id && user.role !== "moderator") {
      throw new AppError("Only the author or a moderator can delete this post.", 403);
    }

    db.prepare("DELETE FROM community_posts WHERE id = ?").run(id);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    if (isAppError(err)) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Failed to delete post" },
      { status: 500 }
    );
  }
}
