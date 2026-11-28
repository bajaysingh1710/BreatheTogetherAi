import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import {
  createSessionForUser,
  SESSION_COOKIE_NAME,
  verifyPassword,
} from "@/lib/auth";
import { AppError, isAppError, ValidationError } from "@/lib/errors";

const LoginSchema = z.object({
  email: z.string().trim().email("Valid email required").toLowerCase(),
  password: z.string().min(1, "Password is required"),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError("Invalid login input", "Email and password required.");
    }

    const { email, password } = parsed.data;
    const db = getDb();

    const row = db
      .prepare(
        `SELECT id, name, email, password_hash, role, age_group, verified, community_code
         FROM users WHERE email = ?`
      )
      .get(email) as
      | {
          id: string;
          name: string;
          email: string;
          password_hash: string;
          role: "member" | "moderator";
          age_group: "adult_18_plus" | "minor_restricted";
          verified: number;
          community_code: string | null;
        }
      | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      throw new AppError("Invalid email or password", 401);
    }

    const session = createSessionForUser(row.id);

    const res = NextResponse.json({
      user: {
        id: row.id,
        name: row.name,
        email: row.email,
        role: row.role,
        ageGroup: row.age_group,
        verified: Boolean(row.verified),
        communityCode: row.community_code,
      },
    });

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
    return NextResponse.json({ error: "Login failed" }, { status: 500 });
  }
}
