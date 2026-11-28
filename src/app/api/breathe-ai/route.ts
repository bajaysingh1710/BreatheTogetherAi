import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { getServerEnv } from "@/lib/env";
import {
  compareRoutes,
  fetchEnvironmentalIntelligence,
} from "@/lib/environmental-client";
import { findCommunityMatches } from "@/lib/community-matcher";
import {
  getCachedResponse,
  hashCacheInput,
  setCachedResponse,
} from "@/lib/cache";
import { GenerationError, isAppError, ValidationError } from "@/lib/errors";
import { sanitizeForPrompt } from "@/lib/sanitize";
import { logError, logWarn } from "@/lib/logger";

const BreatheAiRequestSchema = z.object({
  message: z.string().trim().min(2).max(500),
  lat: z.number().min(-90).max(90).default(28.6139),
  lng: z.number().min(-180).max(180).default(77.209),
  locationName: z.string().trim().max(120).default("New Delhi, India"),
  origin: z.string().trim().max(120).optional(),
  destination: z.string().trim().max(120).optional(),
  imageBase64: z.string().max(1_500_000).optional(),
  imageMimeType: z
    .enum(["image/png", "image/jpeg", "image/webp"])
    .optional(),
});

const BreatheAiOutputSchema = z.object({
  answer: z.string(),
  healthPrecautions: z.array(z.string()),
  routeAdvice: z.string().nullable(),
  communityOpportunities: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      category: z.string(),
      areaName: z.string(),
    })
  ),
  imageObservation: z
    .object({
      visualSummary: z.string(),
      detectedSigns: z.array(z.string()),
      suggestedReportType: z.enum([
        "smoke",
        "dust",
        "open_burning",
        "unusual_pollution",
        "poor_visibility",
      ]),
      accuracyDisclaimer: z.string(),
    })
    .nullable(),
  proactiveAlerts: z.array(z.string()),
  citations: z.array(z.string()),
});

export async function POST(req: NextRequest) {
  const requestId = crypto.randomUUID();
  const startTime = Date.now();

  try {
    const body = await req.json();
    const parsed = BreatheAiRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(
        "Invalid Breathe AI request",
        parsed.error.issues[0]?.message ?? "Validation failed"
      );
    }

    const input = parsed.data;
    const cleanMessage = sanitizeForPrompt(input.message, 400);
    const hasImage = Boolean(input.imageBase64 && input.imageMimeType);

    // Cache only text-only queries (skip image uploads)
    const cacheKey = !hasImage
      ? hashCacheInput({
          message: cleanMessage,
          lat: Number(input.lat.toFixed(2)),
          lng: Number(input.lng.toFixed(2)),
          origin: input.origin ?? "",
          destination: input.destination ?? "",
        })
      : null;

    if (cacheKey) {
      const cached = getCachedResponse<Record<string, unknown>>(cacheKey);
      if (cached) {
        return NextResponse.json(cached, {
          headers: {
            "X-Cache": "HIT",
            "X-Request-ID": requestId,
            "X-Response-Time": `${Date.now() - startTime}ms`,
          },
        });
      }
    }

    // 1. Backend Retrieval: Live Environmental Data (Open-Meteo)
    let envData = null;
    try {
      envData = await fetchEnvironmentalIntelligence(
        input.lat,
        input.lng,
        input.locationName
      );
    } catch (err) {
      logWarn("Open-Meteo unavailable during Breathe AI retrieval", {
        error: err instanceof Error ? err.message : "unknown",
      });
    }

    // 2. Backend Retrieval: Active Community Posts & Reports (isolated so DB errors never break AI)
    let communityPosts: Array<{
      id: string;
      category: string;
      title: string;
      description: string;
      area_name: string;
    }> = [];
    let communityReports: Array<{
      id: string;
      report_type: string;
      severity: string;
      description: string;
      area_name: string;
    }> = [];
    let matches: ReturnType<typeof findCommunityMatches> = [];

    try {
      const db = getDb();
      const nowIso = new Date().toISOString();
      communityPosts = db
        .prepare(
          `SELECT id, category, title, description, area_name
           FROM community_posts
           WHERE status = 'active' AND expires_at > ?
           ORDER BY created_at DESC LIMIT 8`
        )
        .all(nowIso) as typeof communityPosts;

      communityReports = db
        .prepare(
          `SELECT id, report_type, severity, description, area_name
           FROM community_reports
           WHERE status = 'active' AND expires_at > ?
           ORDER BY created_at DESC LIMIT 5`
        )
        .all(nowIso) as typeof communityReports;

      matches = findCommunityMatches();
    } catch (err) {
      logWarn("Community DB retrieval failed during Breathe AI request", {
        error: err instanceof Error ? err.message : "unknown",
      });
    }

    // 3. Backend Retrieval: Optional Route Comparison
    let routeData = null;
    if (input.origin && input.destination) {
      try {
        routeData = await compareRoutes(input.origin, input.destination);
      } catch (err) {
        logWarn("Route comparison unavailable during Breathe AI retrieval", {
          error: err instanceof Error ? err.message : "unknown",
        });
      }
    }

    // Build proactive alerts from real retrieved data
    const proactiveAlerts: string[] = [];
    if (envData?.airQuality.aqi !== null && envData?.airQuality.aqi !== undefined) {
      if (envData.airQuality.aqi > 150) {
        proactiveAlerts.push(
          `Air Quality Alert: Regional AQI is ${envData.airQuality.aqi} (${envData.airQuality.category}). Limit strenuous outdoor exertion.`
        );
      }
    }
    if (envData?.fogAndVisibility.fogRisk === "High") {
      proactiveAlerts.push(
        `Visibility Alert: Low visibility (${envData.fogAndVisibility.visibilityMeters}m, High fog risk). Prioritize road safety.`
      );
    }
    if (communityReports.length > 0) {
      proactiveAlerts.push(
        `${communityReports.length} active community observation(s) reported nearby (e.g., ${communityReports[0].report_type.replace("_", " ")} in ${communityReports[0].area_name}).`
      );
    }

    const env = getServerEnv();
    let aiMode: "gemini-live" | "grounded-retrieval-demo" =
      "grounded-retrieval-demo";
    let resultPayload: z.infer<typeof BreatheAiOutputSchema> | null = null;

    if (env.geminiApiKey) {
      try {
        const ai = new GoogleGenAI({ apiKey: env.geminiApiKey });
        const groundedContext = {
          location: input.locationName,
          environmentalData: envData
            ? {
                aqi: envData.airQuality.aqi,
                category: envData.airQuality.category,
                pm25: envData.airQuality.pm25,
                pm10: envData.airQuality.pm10,
                visibilityMeters: envData.fogAndVisibility.visibilityMeters,
                fogRisk: envData.fogAndVisibility.fogRisk,
                windSpeedKmh: envData.fogAndVisibility.windSpeedKmh,
                source: envData.airQuality.source,
                updatedAt: envData.airQuality.updatedAt,
              }
            : "UNAVAILABLE",
          routeComparison: routeData
            ? routeData.routes.map((r) => ({
                preference: r.preference,
                distanceKm: r.distanceKm,
                durationMinutes: r.durationMinutes,
                estimatedAqi: r.estimatedAqi,
                visibilityHazard: r.visibilityHazard,
              }))
            : "NOT_REQUESTED_OR_UNAVAILABLE",
          communityPosts,
          communityReports,
          smartMatches: matches,
        };

        const systemInstruction = `You are Breathe AI, an environmental and community assistant for BreatheTogether AI.
STRICT RELIABILITY RULES:
1. Use ONLY the retrieved data provided in GROUNDED_CONTEXT. Never invent AQI values, weather numbers, routes, or community posts.
2. If data is "UNAVAILABLE", explicitly state that live data is unavailable.
3. Clearly distinguish Measured/Modelled Data (Open-Meteo), Estimated Values (routes/impact), and Community Observations.
4. Safety always overrides minor AQI savings when visibility is poor.
5. If an image is provided, describe visible signs of smoke, dust, or fog, explain uncertainty, and ALWAYS include an accuracyDisclaimer stating that an image cannot establish an accurate AQI value or prove air safety.
6. Return ONLY valid JSON matching the requested schema.`;

        const contents: Array<
          | string
          | { inlineData: { data: string; mimeType: string } }
        > = [
          `${systemInstruction}\n\nGROUNDED_CONTEXT:\n${JSON.stringify(
            groundedContext
          )}\n\nUSER_QUESTION: ${cleanMessage}\n\nReturn JSON with keys: answer (string), healthPrecautions (string[]), routeAdvice (string|null), communityOpportunities (array of {id, title, category, areaName}), imageObservation (null unless image provided: {visualSummary, detectedSigns, suggestedReportType, accuracyDisclaimer}), proactiveAlerts (string[]), citations (string[]).`,
        ];

        if (hasImage && input.imageBase64 && input.imageMimeType) {
          contents.push({
            inlineData: {
              data: input.imageBase64,
              mimeType: input.imageMimeType,
            },
          });
        }

        const response = await ai.models.generateContent({
          model: "gemini-2.5-flash",
          contents,
          config: { responseMimeType: "application/json" },
        });

        const rawText = (response.text ?? "")
          .replace(/^```json\s*/i, "")
          .replace(/^```\s*/i, "")
          .replace(/```\s*$/i, "")
          .trim();
        const parsedJson = JSON.parse(rawText);
        const validated = BreatheAiOutputSchema.safeParse(parsedJson);
        if (!validated.success) {
          logError("Gemini returned unexpected JSON schema", {
            requestId,
            issues: validated.error.issues.map((i) => i.message),
          });
          throw new GenerationError(
            "Breathe AI received an invalid response format from Gemini. Please try again."
          );
        }
        resultPayload = validated.data;
        aiMode = "gemini-live";
      } catch (err) {
        if (isAppError(err)) throw err;
        logError("Gemini API call failed", {
          requestId,
          error: err instanceof Error ? err.message : "unknown",
        });
        throw new GenerationError(
          "Breathe AI could not reach Gemini right now. Please verify GEMINI_API_KEY and try again."
        );
      }
    }

    // Deterministic Grounded Retrieval fallback (zero invented numbers!)
    if (!resultPayload) {
      const aqi = envData?.airQuality.aqi;
      const cat = envData?.airQuality.category ?? "Unavailable";
      const vis = envData?.fogAndVisibility.visibilityMeters;
      const fog = envData?.fogAndVisibility.fogRisk ?? "Unavailable";

      const parts: string[] = [];
      if (envData) {
        parts.push(
          `In ${envData.locationName}, the modelled regional AQI is ${
            aqi ?? "unavailable"
          } (${cat}) with PM2.5 at ${
            envData.airQuality.pm25 ?? "N/A"
          } µg/m³. Visibility is ${
            vis ?? "N/A"
          }m (Fog Risk: ${fog}).`
        );
      } else {
        parts.push(
          "Live environmental readings from Open-Meteo are currently unavailable. Please check your connection or retry shortly."
        );
      }

      if (communityPosts.length > 0) {
        parts.push(
          `I found ${communityPosts.length} active community listing(s) nearby, including "${communityPosts[0].title}" in ${communityPosts[0].area_name}.`
        );
      }

      if (hasImage) {
        parts.push(
          "Image received: Grounded Demo Mode cannot run vision inference without GEMINI_API_KEY configured. Note that even with AI vision, an image cannot establish an accurate AQI value—you can still submit it as a Community Observation."
        );
      }

      const precautions: string[] = [];
      if (aqi !== null && aqi !== undefined && aqi > 150) {
        precautions.push(
          "Use an N95/FFP2 mask outdoors and keep windows closed during peak pollution hours."
        );
        precautions.push(
          "Shift vigorous outdoor exercise indoors until regional AQI improves."
        );
      } else if (aqi !== null && aqi !== undefined && aqi > 100) {
        precautions.push(
          "Sensitive groups (children, elderly, respiratory conditions) should reduce prolonged outdoor exertion."
        );
      } else {
        precautions.push(
          "Check local community observations before planning outdoor activities."
        );
      }

      if (fog === "High" || fog === "Moderate") {
        precautions.push(
          "Low visibility detected: use fog lights, slow down, and prefer transit over solo driving."
        );
      }

      resultPayload = {
        answer: parts.join(" "),
        healthPrecautions: precautions,
        routeAdvice: routeData
          ? `Found ${routeData.routes.length} route option(s) from ${routeData.origin.name} to ${routeData.destination.name}. ${routeData.dataNotice}`
          : null,
        communityOpportunities: communityPosts.slice(0, 3).map((p) => ({
          id: p.id,
          title: p.title,
          category: p.category,
          areaName: p.area_name,
        })),
        imageObservation: hasImage
          ? {
              visualSummary:
                "Visual AI analysis requires GEMINI_API_KEY in .env.local. You may still log your observation for neighbors.",
              detectedSigns: ["Pending user verification"],
              suggestedReportType: "smoke",
              accuracyDisclaimer:
                "An image cannot establish an accurate AQI value or confirm air safety.",
            }
          : null,
        proactiveAlerts,
        citations: [
          envData
            ? `Modelled Regional AQI & Weather: ${envData.airQuality.source} (${envData.airQuality.updatedAt})`
            : "Environmental Data: Unavailable",
          `Community Database: ${communityPosts.length} active posts, ${communityReports.length} observations`,
          ...(routeData ? [`Routing: ${routeData.source}`] : []),
        ],
      };
    }

    const finalResponse = {
      mode: aiMode,
      ...resultPayload,
      proactiveAlerts:
        resultPayload.proactiveAlerts.length > 0
          ? resultPayload.proactiveAlerts
          : proactiveAlerts,
    };

    if (cacheKey) {
      setCachedResponse(cacheKey, finalResponse);
    }

    return NextResponse.json(finalResponse, {
      headers: {
        "X-Cache": "MISS",
        "X-Request-ID": requestId,
        "X-Response-Time": `${Date.now() - startTime}ms`,
      },
    });
  } catch (err) {
    if (isAppError(err)) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Breathe AI encountered an unexpected error" },
      { status: 500 }
    );
  }
}
