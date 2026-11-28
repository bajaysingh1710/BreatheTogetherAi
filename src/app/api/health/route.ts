import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";

export async function GET() {
  const env = getServerEnv();

  return NextResponse.json(
    {
      status: "ok",
      service: "breathe-together-ai",
      timestamp: new Date().toISOString(),
      integrations: {
        breatheAi: env.geminiApiKey
          ? "configured (gemini-api-key)"
          : env.googleCloudProject
            ? "configured (vertex-ai-adc)"
            : "unconfigured",
        environmentalData: "open-meteo (no key required)",
        routing: "osrm (no key required)",
        maps: "leaflet + openstreetmap/carto",
      },
    },
    { status: 200 }
  );
}
