import { NextRequest, NextResponse } from "next/server";
import {
  fetchEnvironmentalIntelligence,
  geocodeLocation,
} from "@/lib/environmental-client";
import { isAppError } from "@/lib/errors";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = req.nextUrl;
    const query = searchParams.get("q")?.trim();
    const latParam = searchParams.get("lat");
    const lngParam = searchParams.get("lng");

    let lat = 28.6139;
    let lng = 77.209;
    let locationName = "New Delhi, India";

    if (query) {
      const geo = await geocodeLocation(query);
      lat = geo.coordinates.lat;
      lng = geo.coordinates.lng;
      locationName = geo.name;
    } else if (latParam && lngParam) {
      const parsedLat = Number(latParam);
      const parsedLng = Number(lngParam);
      if (
        !Number.isNaN(parsedLat) &&
        !Number.isNaN(parsedLng) &&
        parsedLat >= -90 &&
        parsedLat <= 90 &&
        parsedLng >= -180 &&
        parsedLng <= 180
      ) {
        lat = parsedLat;
        lng = parsedLng;
        locationName =
          searchParams.get("name")?.trim() ||
          `${parsedLat.toFixed(3)}, ${parsedLng.toFixed(3)}`;
      }
    }

    const data = await fetchEnvironmentalIntelligence(lat, lng, locationName);
    return NextResponse.json(data);
  } catch (err) {
    if (isAppError(err)) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Failed to fetch environmental intelligence" },
      { status: 500 }
    );
  }
}
