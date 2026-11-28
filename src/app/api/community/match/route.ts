import { NextRequest, NextResponse } from "next/server";
import {
  buildSafeMeetupSuggestion,
  findCommunityMatches,
} from "@/lib/community-matcher";
import { fetchEnvironmentalIntelligence } from "@/lib/environmental-client";

export async function GET(req: NextRequest) {
  const lat = Number(req.nextUrl.searchParams.get("lat") ?? "28.6139");
  const lng = Number(req.nextUrl.searchParams.get("lng") ?? "77.2090");

  const matches = findCommunityMatches();

  let aqi: number | null = null;
  let fogRisk = "Unavailable";
  try {
    const env = await fetchEnvironmentalIntelligence(
      Number.isNaN(lat) ? 28.6139 : lat,
      Number.isNaN(lng) ? 77.209 : lng
    );
    aqi = env.airQuality.aqi;
    fogRisk = env.fogAndVisibility.fogRisk;
  } catch {
    // Gracefully degrade meetup suggestion if Open-Meteo is unreachable
  }

  const meetupSuggestion = buildSafeMeetupSuggestion(aqi, fogRisk);

  return NextResponse.json({
    matches,
    meetupSuggestion,
  });
}
