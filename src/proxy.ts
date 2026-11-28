import { NextRequest, NextResponse } from "next/server";

const ipMap = new Map<string, { count: number; resetAt: number }>();
const LIMIT = 40;
const WINDOW_MS = 60_000;
const MAX_TRACKED_IPS = 1000;

function pruneExpiredEntries(now: number): void {
  if (ipMap.size < MAX_TRACKED_IPS) return;
  for (const [key, val] of ipMap.entries()) {
    if (now > val.resetAt) {
      ipMap.delete(key);
    }
  }
  if (ipMap.size >= MAX_TRACKED_IPS) {
    const firstKey = ipMap.keys().next().value;
    if (firstKey) ipMap.delete(firstKey);
  }
}

export function proxy(req: NextRequest) {
  if (!req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const now = Date.now();
  pruneExpiredEntries(now);

  const entry = ipMap.get(ip);

  if (!entry || now > entry.resetAt) {
    ipMap.set(ip, { count: 1, resetAt: now + WINDOW_MS });
  } else if (entry.count >= LIMIT) {
    const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
    return NextResponse.json(
      { error: "Rate limit exceeded", retryAfterSeconds: retryAfter },
      { status: 429, headers: { "Retry-After": String(retryAfter) } }
    );
  } else {
    entry.count++;
  }

  return NextResponse.next();
}

export const config = {
  matcher: "/api/:path*",
};
