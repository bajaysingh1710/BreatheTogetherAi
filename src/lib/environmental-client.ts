import { z } from "zod";
import { AppError } from "./errors";
import { logWarn } from "./logger";
import type { AqiCategory, Coordinates } from "@/types";

export interface StationPoint {
  id: string;
  label: string;
  coordinates: Coordinates;
  aqi: number | null;
  category: AqiCategory | "Unavailable";
  pm25: number | null;
  pm10: number | null;
  visibilityMeters: number | null;
  fogRisk: "Low" | "Moderate" | "High" | "Unavailable";
  measurementType: "Modelled Regional Grid";
  source: string;
  updatedAt: string;
}

export interface HourlyForecastPoint {
  time: string;
  aqi: number | null;
  pm25: number | null;
  visibilityMeters: number | null;
}

export interface EnvironmentalIntelligenceResponse {
  locationName: string;
  coordinates: Coordinates;
  airQuality: {
    aqi: number | null;
    category: AqiCategory | "Unavailable";
    pm25: number | null;
    pm10: number | null;
    no2: number | null;
    ozone: number | null;
    source: string;
    measurementType: string;
    confidence: "Regional Model Estimate";
    updatedAt: string;
  };
  fogAndVisibility: {
    visibilityMeters: number | null;
    fogRisk: "Low" | "Moderate" | "High" | "Unavailable";
    humidityPercent: number | null;
    temperatureC: number | null;
    windSpeedKmh: number | null;
    weatherSummary: string;
    source: string;
    updatedAt: string;
  };
  hourlyForecast: HourlyForecastPoint[];
  stations: StationPoint[];
}

export interface EvaluatedRoute {
  id: string;
  preference: "Fastest" | "Cleaner-air" | "Balanced";
  distanceKm: number;
  durationMinutes: number;
  estimatedAqi: number | null;
  visibilityMeters: number | null;
  visibilityHazard: boolean;
  safetyWarning: string | null;
  geometry: Coordinates[];
}

export interface RouteComparisonResult {
  origin: { name: string; coordinates: Coordinates };
  destination: { name: string; coordinates: Coordinates };
  routes: EvaluatedRoute[];
  recommendedRouteId: string | null;
  safetyPriorityApplied: boolean;
  dataNotice: string;
  source: string;
  updatedAt: string;
}

export function classifyAqi(aqi: number | null): AqiCategory | "Unavailable" {
  if (aqi === null || Number.isNaN(aqi)) return "Unavailable";
  if (aqi <= 50) return "Good";
  if (aqi <= 100) return "Moderate";
  if (aqi <= 150) return "Sensitive";
  if (aqi <= 200) return "Unhealthy";
  if (aqi <= 300) return "Very Unhealthy";
  return "Hazardous";
}

export function classifyFogRisk(
  visibilityMeters: number | null,
  weatherCode: number | null
): "Low" | "Moderate" | "High" | "Unavailable" {
  if (visibilityMeters === null) return "Unavailable";
  const isFogCode = weatherCode === 45 || weatherCode === 48;
  if (visibilityMeters < 500 || (isFogCode && visibilityMeters < 1000)) {
    return "High";
  }
  if (visibilityMeters < 2000 || isFogCode) {
    return "Moderate";
  }
  return "Low";
}

function describeWeatherCode(code: number | null): string {
  if (code === null) return "Unavailable";
  if (code === 0) return "Clear sky";
  if (code <= 3) return "Partly cloudy";
  if (code === 45 || code === 48) return "Fog / Mist";
  if (code >= 51 && code <= 67) return "Drizzle / Rain";
  if (code >= 71 && code <= 77) return "Snow";
  if (code >= 80 && code <= 99) return "Showers / Thunderstorm";
  return "Variable conditions";
}

const GeocodeResponseSchema = z.object({
  results: z
    .array(
      z.object({
        name: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        country: z.string().optional(),
        admin1: z.string().optional(),
      })
    )
    .optional(),
});

export async function geocodeLocation(
  query: string
): Promise<{ name: string; coordinates: Coordinates }> {
  const coordMatch = query.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (coordMatch) {
    const lat = Number(coordMatch[1]);
    const lng = Number(coordMatch[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return {
        name: `${lat.toFixed(3)}, ${lng.toFixed(3)}`,
        coordinates: { lat, lng },
      };
    }
  }

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    query.trim()
  )}&count=1&language=en&format=json`;

  try {
    const res = await fetch(url, { next: { revalidate: 300 } });
    if (res.ok) {
      const json = await res.json();
      const parsed = GeocodeResponseSchema.safeParse(json);
      const first = parsed.success ? parsed.data.results?.[0] : undefined;
      if (first) {
        const parts = [first.name, first.admin1, first.country].filter(Boolean);
        return {
          name: parts.join(", "),
          coordinates: { lat: first.latitude, lng: first.longitude },
        };
      }
    }
  } catch {
    // Fall through to Nominatim
  }

  // Fallback to OpenStreetMap Nominatim for landmarks, neighborhoods & streets
  const nomUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
    query.trim()
  )}&format=json&limit=1`;
  const nomRes = await fetch(nomUrl, {
    headers: { "User-Agent": "BreatheTogetherAI/1.0 (environmental-app)" },
    cache: "no-store",
  });
  if (!nomRes.ok) {
    throw new AppError("Geocoding service unavailable", 502);
  }
  const nomJson = (await nomRes.json()) as Array<{
    display_name?: string;
    lat?: string;
    lon?: string;
  }>;
  const hit = nomJson?.[0];
  if (!hit?.lat || !hit?.lon) {
    throw new AppError(`Location not found: "${query}"`, 404);
  }
  return {
    name: (hit.display_name ?? query).split(",").slice(0, 3).join(","),
    coordinates: { lat: Number(hit.lat), lng: Number(hit.lon) },
  };
}

async function fetchOpenMeteoPoint(
  lat: number,
  lng: number,
  includeHourly = false
) {
  const aqUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lng}&current=us_aqi,pm2_5,pm10,nitrogen_dioxide,ozone${
    includeHourly ? "&hourly=us_aqi,pm2_5&forecast_days=1" : ""
  }`;
  const wxUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,visibility,wind_speed_10m,weather_code${
    includeHourly ? "&hourly=visibility&forecast_days=1" : ""
  }`;

  const [aqRes, wxRes] = await Promise.all([
    fetch(aqUrl, { cache: "no-store" }),
    fetch(wxUrl, { cache: "no-store" }),
  ]);

  if (!aqRes.ok || !wxRes.ok) {
    throw new AppError(
      "Live environmental data provider (Open-Meteo) is temporarily unavailable.",
      502
    );
  }

  const [aqJson, wxJson] = await Promise.all([aqRes.json(), wxRes.json()]);
  return {
    aq: aqJson?.current ?? {},
    wx: wxJson?.current ?? {},
    aqHourly: aqJson?.hourly ?? null,
    wxHourly: wxJson?.hourly ?? null,
  };
}

export async function fetchEnvironmentalIntelligence(
  lat: number,
  lng: number,
  locationName?: string
): Promise<EnvironmentalIntelligenceResponse> {
  const offsets: Array<{ id: string; label: string; dLat: number; dLng: number }> = [
    { id: "center", label: locationName ?? "Selected Area", dLat: 0, dLng: 0 },
    { id: "north", label: "North Sector (~7.5km)", dLat: 0.068, dLng: 0 },
    { id: "south", label: "South Sector (~7.5km)", dLat: -0.068, dLng: 0 },
    { id: "east", label: "East Sector (~7.5km)", dLat: 0, dLng: 0.075 },
    { id: "west", label: "West Sector (~7.5km)", dLat: 0, dLng: -0.075 },
  ];

  const results = await Promise.allSettled(
    offsets.map((pt, idx) =>
      fetchOpenMeteoPoint(lat + pt.dLat, lng + pt.dLng, idx === 0)
    )
  );

  const centerResult = results[0];
  if (centerResult.status !== "fulfilled") {
    throw new AppError(
      "Unable to retrieve live air quality and weather readings from Open-Meteo.",
      502
    );
  }

  const center = centerResult.value;
  const nowIso = new Date().toISOString();

  const stations: StationPoint[] = offsets.map((pt, idx) => {
    const r = results[idx];
    if (r.status !== "fulfilled") {
      return {
        id: pt.id,
        label: pt.label,
        coordinates: { lat: lat + pt.dLat, lng: lng + pt.dLng },
        aqi: null,
        category: "Unavailable",
        pm25: null,
        pm10: null,
        visibilityMeters: null,
        fogRisk: "Unavailable",
        measurementType: "Modelled Regional Grid",
        source: "Open-Meteo CAMS/IFS",
        updatedAt: nowIso,
      };
    }

    const aqi =
      typeof r.value.aq.us_aqi === "number" ? Math.round(r.value.aq.us_aqi) : null;
    const vis =
      typeof r.value.wx.visibility === "number"
        ? Math.round(r.value.wx.visibility)
        : null;
    const wxCode =
      typeof r.value.wx.weather_code === "number" ? r.value.wx.weather_code : null;

    return {
      id: pt.id,
      label: pt.label,
      coordinates: { lat: lat + pt.dLat, lng: lng + pt.dLng },
      aqi,
      category: classifyAqi(aqi),
      pm25:
        typeof r.value.aq.pm2_5 === "number"
          ? Number(r.value.aq.pm2_5.toFixed(1))
          : null,
      pm10:
        typeof r.value.aq.pm10 === "number"
          ? Number(r.value.aq.pm10.toFixed(1))
          : null,
      visibilityMeters: vis,
      fogRisk: classifyFogRisk(vis, wxCode),
      measurementType: "Modelled Regional Grid",
      source: "Open-Meteo CAMS/IFS",
      updatedAt: r.value.aq.time ?? nowIso,
    };
  });

  const centerAqi =
    typeof center.aq.us_aqi === "number" ? Math.round(center.aq.us_aqi) : null;
  const centerVis =
    typeof center.wx.visibility === "number"
      ? Math.round(center.wx.visibility)
      : null;
  const centerWxCode =
    typeof center.wx.weather_code === "number" ? center.wx.weather_code : null;

  const hourlyTimes: string[] = Array.isArray(center.aqHourly?.time)
    ? center.aqHourly.time
    : [];
  const currentHourPrefix = new Date().toISOString().slice(0, 13);
  const startIdx = Math.max(
    0,
    hourlyTimes.findIndex((t) => t >= currentHourPrefix)
  );
  const hourlyForecast: HourlyForecastPoint[] = hourlyTimes
    .slice(startIdx, startIdx + 12)
    .map((time, idx) => {
      const i = startIdx + idx;
      const aqiVal = center.aqHourly?.us_aqi?.[i];
      const pm25Val = center.aqHourly?.pm2_5?.[i];
      const visVal = center.wxHourly?.visibility?.[i];
      return {
        time,
        aqi: typeof aqiVal === "number" ? Math.round(aqiVal) : null,
        pm25: typeof pm25Val === "number" ? Number(pm25Val.toFixed(1)) : null,
        visibilityMeters: typeof visVal === "number" ? Math.round(visVal) : null,
      };
    });

  return {
    locationName: locationName ?? `${lat.toFixed(3)}, ${lng.toFixed(3)}`,
    coordinates: { lat, lng },
    airQuality: {
      aqi: centerAqi,
      category: classifyAqi(centerAqi),
      pm25:
        typeof center.aq.pm2_5 === "number"
          ? Number(center.aq.pm2_5.toFixed(1))
          : null,
      pm10:
        typeof center.aq.pm10 === "number"
          ? Number(center.aq.pm10.toFixed(1))
          : null,
      no2:
        typeof center.aq.nitrogen_dioxide === "number"
          ? Number(center.aq.nitrogen_dioxide.toFixed(1))
          : null,
      ozone:
        typeof center.aq.ozone === "number"
          ? Number(center.aq.ozone.toFixed(1))
          : null,
      source: "Open-Meteo Air Quality API (CAMS Global)",
      measurementType: "Regional atmospheric model (not street-level sensor)",
      confidence: "Regional Model Estimate",
      updatedAt: center.aq.time ?? nowIso,
    },
    fogAndVisibility: {
      visibilityMeters: centerVis,
      fogRisk: classifyFogRisk(centerVis, centerWxCode),
      humidityPercent:
        typeof center.wx.relative_humidity_2m === "number"
          ? Math.round(center.wx.relative_humidity_2m)
          : null,
      temperatureC:
        typeof center.wx.temperature_2m === "number"
          ? Number(center.wx.temperature_2m.toFixed(1))
          : null,
      windSpeedKmh:
        typeof center.wx.wind_speed_10m === "number"
          ? Number(center.wx.wind_speed_10m.toFixed(1))
          : null,
      weatherSummary: describeWeatherCode(centerWxCode),
      source: "Open-Meteo Weather Forecast API",
      updatedAt: center.wx.time ?? nowIso,
    },
    hourlyForecast,
    stations,
  };
}

export function selectSafeRecommendedRoute(routes: EvaluatedRoute[]): {
  recommendedRouteId: string | null;
  safetyPriorityApplied: boolean;
} {
  if (routes.length === 0) {
    return { recommendedRouteId: null, safetyPriorityApplied: false };
  }

  const safeRoutes = routes.filter((r) => !r.visibilityHazard);
  const hazardousRoutes = routes.filter((r) => r.visibilityHazard);

  if (safeRoutes.length === 0) {
    // All routes have visibility hazard; pick shortest duration and warn clearly
    const fastest = [...routes].sort(
      (a, b) => a.durationMinutes - b.durationMinutes
    )[0];
    return { recommendedRouteId: fastest.id, safetyPriorityApplied: true };
  }

  const bestSafe = [...safeRoutes].sort((a, b) => {
    const aScore = (a.estimatedAqi ?? 100) * 0.6 + a.durationMinutes * 1.2;
    const bScore = (b.estimatedAqi ?? 100) * 0.6 + b.durationMinutes * 1.2;
    return aScore - bScore;
  })[0];

  return {
    recommendedRouteId: bestSafe.id,
    safetyPriorityApplied: hazardousRoutes.length > 0,
  };
}

export async function compareRoutes(
  originQuery: string,
  destQuery: string
): Promise<RouteComparisonResult> {
  const [origin, destination] = await Promise.all([
    geocodeLocation(originQuery),
    geocodeLocation(destQuery),
  ]);

  const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${origin.coordinates.lng},${origin.coordinates.lat};${destination.coordinates.lng},${destination.coordinates.lat}?alternatives=3&overview=full&geometries=geojson`;

  const osrmRes = await fetch(osrmUrl, { cache: "no-store" });
  if (!osrmRes.ok) {
    throw new AppError("Routing service (OSRM) is unavailable.", 502);
  }

  const osrmJson = await osrmRes.json();
  const rawRoutes: Array<{
    distance: number;
    duration: number;
    geometry: { coordinates: [number, number][] };
  }> = Array.isArray(osrmJson?.routes) ? osrmJson.routes.slice(0, 3) : [];

  if (rawRoutes.length === 0) {
    throw new AppError("No drivable route found between those locations.", 404);
  }

  const evaluated: EvaluatedRoute[] = await Promise.all(
    rawRoutes.map(async (r, index) => {
      const coords: Coordinates[] = r.geometry.coordinates.map(([lng, lat]) => ({
        lat,
        lng,
      }));
      const mid = coords[Math.floor(coords.length / 2)] ?? origin.coordinates;

      let estimatedAqi: number | null = null;
      let visibilityMeters: number | null = null;
      try {
        const pt = await fetchOpenMeteoPoint(mid.lat, mid.lng);
        estimatedAqi =
          typeof pt.aq.us_aqi === "number" ? Math.round(pt.aq.us_aqi) : null;
        visibilityMeters =
          typeof pt.wx.visibility === "number"
            ? Math.round(pt.wx.visibility)
            : null;
      } catch (err) {
        logWarn("Failed to sample midpoint AQI for route", {
          routeIndex: index,
          error: err instanceof Error ? err.message : "unknown",
        });
      }

      const visibilityHazard =
        visibilityMeters !== null && visibilityMeters < 500;

      return {
        id: `route-${index + 1}`,
        preference:
          index === 0 ? "Fastest" : index === 1 ? "Balanced" : "Cleaner-air",
        distanceKm: Number((r.distance / 1000).toFixed(1)),
        durationMinutes: Math.max(1, Math.round(r.duration / 60)),
        estimatedAqi,
        visibilityMeters,
        visibilityHazard,
        safetyWarning: visibilityHazard
          ? `Visibility hazard (${visibilityMeters}m). Safety priority excludes this route from cleaner-air recommendation.`
          : null,
        geometry: coords,
      };
    })
  );

  // Label lowest-AQI safe route as Cleaner-air if multiple routes exist
  const safeSortedByAqi = evaluated
    .filter((r) => !r.visibilityHazard && r.estimatedAqi !== null)
    .sort((a, b) => (a.estimatedAqi ?? 999) - (b.estimatedAqi ?? 999));

  if (safeSortedByAqi.length > 0 && evaluated.length > 1) {
    const cleanest = safeSortedByAqi[0];
    if (cleanest.id !== evaluated[0].id) {
      cleanest.preference = "Cleaner-air";
    }
  }

  const { recommendedRouteId, safetyPriorityApplied } =
    selectSafeRecommendedRoute(evaluated);

  const dataNotice =
    evaluated.length === 1
      ? "Only 1 road route was returned by OSRM for this origin/destination. AQI values are regional midpoint estimates, not street-level sensors."
      : "Up to 3 OSRM routes compared using regional Open-Meteo midpoint AQI & visibility estimates. Safety takes priority over minor AQI differences.";

  return {
    origin,
    destination,
    routes: evaluated,
    recommendedRouteId,
    safetyPriorityApplied,
    dataNotice,
    source: "OSRM + Open-Meteo",
    updatedAt: new Date().toISOString(),
  };
}
