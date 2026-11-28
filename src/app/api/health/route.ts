import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { getDb, getDbStorageMode } from "@/lib/db";

export async function GET() {
  const env = getServerEnv();
  let dbStatus = "ok";
  try {
    getDb();
  } catch {
    dbStatus = "error";
  }

  return NextResponse.json(
    {
      status: dbStatus === "ok" ? "ok" : "degraded",
      service: "breathe-together-ai",
      timestamp: new Date().toISOString(),
      integrations: {
        database: `${dbStatus} (${getDbStorageMode()})`,
        breatheAi: env.geminiApiKey
          ? "configured (gemini-api-key)"
          : env.googleCloudProject
            ? "configured (vertex-ai-adc)"
            : "unconfigured (grounded-retrieval-demo)",
        environmentalData: "open-meteo (no key required)",
        geocoding: "open-meteo + nominatim (no key required)",
        routing: "osrm (no key required)",
        maps: "leaflet + openstreetmap",
      },
    },
    { status: 200 }
  );
}
