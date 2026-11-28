import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import {
  createSessionForUser,
  hashPassword,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { isAppError, ValidationError } from "@/lib/errors";
import { logInfo } from "@/lib/logger";

const RegisterSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(60),
  email: z.string().trim().email("Valid email required").toLowerCase(),
  password: z.string().min(8, "Password must be at least 8 characters").max(100),
  ageGroup: z.enum(["adult_18_plus", "minor_restricted"]),
  communityCode: z.string().trim().max(30).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = RegisterSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(
        "Invalid registration details",
        parsed.error.issues[0]?.message ?? "Validation failed"
      );
    }

    const { name, email, password, ageGroup, communityCode } = parsed.data;
    const db = getDb();

    const existing = db
      .prepare("SELECT id FROM users WHERE email = ?")
      .get(email);
    if (existing) {
      throw new ValidationError("Account exists", "Email is already registered.");
    }

    const userId = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const verified = communityCode && communityCode.length >= 4 ? 1 : 0;

    db.prepare(
      `INSERT INTO users (id, name, email, password_hash, role, age_group, verified, community_code, created_at)
       VALUES (?, ?, ?, ?, 'member', ?, ?, ?, ?)`
    ).run(
      userId,
      name,
      email,
      hashPassword(password),
      ageGroup,
      verified,
      communityCode || null,
      nowIso
    );

    const session = createSessionForUser(userId);
    logInfo("User registered", { userId, ageGroup, verified: Boolean(verified) });

    const res = NextResponse.json(
      {
        user: {
          id: userId,
          name,
          email,
          role: "member",
          ageGroup,
          verified: Boolean(verified),
          communityCode: communityCode || null,
        },
      },
      { status: 201 }
    );

    res.cookies.set(SESSION_COOKIE_NAME, session.token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      expires: new Date(session.expiresAt),
      path: "/",
    });

    return res;
  } catch (err) {
    if (isAppError(err)) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Unable to register user" },
      { status: 500 }
    );
  }
}
