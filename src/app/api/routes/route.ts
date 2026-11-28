import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { compareRoutes } from "@/lib/environmental-client";
import { isAppError, ValidationError } from "@/lib/errors";

const RouteRequestSchema = z.object({
  origin: z.string().trim().min(2, "Origin is required").max(120),
  destination: z.string().trim().min(2, "Destination is required").max(120),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = RouteRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(
        "Invalid route request",
        parsed.error.issues[0]?.message ?? "Origin and destination required"
      );
    }

    const comparison = await compareRoutes(
      parsed.data.origin,
      parsed.data.destination
    );
    return NextResponse.json(comparison);
  } catch (err) {
    if (isAppError(err)) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Unable to compare routes" },
      { status: 500 }
    );
  }
}
