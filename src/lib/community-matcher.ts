import { getDb } from "./db";

export interface CommunityMatch {
  id: string;
  matchType: "shared_shopping" | "activity_synergy" | "group_meetup";
  title: string;
  explanation: string;
  postIds: string[];
  areaName: string;
}

export interface MeetupSuggestion {
  venueType: string;
  rationale: string;
  airQualityConsideration: string;
  safetyChecklist: string[];
}

export function findCommunityMatches(): CommunityMatch[] {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const posts = db
    .prepare(
      `SELECT id, category, title, description, area_name, approx_lat, approx_lng
       FROM community_posts
       WHERE status = 'active' AND expires_at > ?
       ORDER BY created_at DESC
       LIMIT 30`
    )
    .all(nowIso) as Array<{
    id: string;
    category: string;
    title: string;
    description: string;
    area_name: string;
    approx_lat: number;
    approx_lng: number;
  }>;

  const matches: CommunityMatch[] = [];

  const groceryPosts = posts.filter(
    (p) =>
      p.category === "request_offer" &&
      /grocer|shop|market|mask|produce|errand/i.test(
        `${p.title} ${p.description}`
      )
  );
  if (groceryPosts.length >= 1) {
    matches.push({
      id: "match-shopping-1",
      matchType: "shared_shopping",
      title: "Neighborhood Shared Shopping Opportunity",
      explanation:
        groceryPosts.length > 1
          ? `${groceryPosts.length} nearby shopping requests/offers can be combined into a single trip.`
          : `"${groceryPosts[0].title}" is open for neighbors to combine errands and avoid extra solo trips.`,
      postIds: groceryPosts.slice(0, 3).map((p) => p.id),
      areaName: groceryPosts[0].area_name,
    });
  }

  const envActivities = posts.filter(
    (p) => p.category === "environmental_activity"
  );
  if (envActivities.length >= 1) {
    matches.push({
      id: "match-env-1",
      matchType: "activity_synergy",
      title: "Environmental Action Coordination",
      explanation:
        envActivities.length > 1
          ? `${envActivities.length} environmental activities are active nearby and can share volunteers or supplies.`
          : `"${envActivities[0].title}" is seeking nearby volunteers for coordinated action.`,
      postIds: envActivities.slice(0, 3).map((p) => p.id),
      areaName: envActivities[0].area_name,
    });
  }

  const groupTrips = posts.filter((p) => p.category === "shared_travel");
  if (groupTrips.length >= 1) {
    matches.push({
      id: "match-travel-1",
      matchType: "group_meetup",
      title: "Verified Public Transit / Group Travel",
      explanation: `Verified adult transit coordination available: "${groupTrips[0].title}".`,
      postIds: groupTrips.slice(0, 2).map((p) => p.id),
      areaName: groupTrips[0].area_name,
    });
  }

  return matches;
}

export function buildSafeMeetupSuggestion(
  aqi: number | null,
  fogRisk: string
): MeetupSuggestion {
  const highPollution = aqi !== null && aqi > 150;
  const highFog = fogRisk === "High";

  if (highPollution || highFog) {
    return {
      venueType: "Public Community Center / Metro Concourse Hall (Indoor)",
      rationale:
        "Accessible via public transit, well-lit, open to the public, and sheltered from outdoor pollution/low visibility.",
      airQualityConsideration: highPollution
        ? `Current regional AQI is ${aqi} (Unhealthy). Outdoor group events should shift indoors or reschedule.`
        : "High fog/low visibility detected. Prefer well-lit transit-connected indoor venues.",
      safetyChecklist: [
        "Public, well-lit, and accessible without private residential addresses",
        "No wood-burning or open-flame activities",
        "Verified adult supervision required if youth participants attend",
      ],
    };
  }

  return {
    venueType: "Municipal Public Park Gate / Neighborhood Library Courtyard",
    rationale:
      "Publicly accessible, transit-friendly, and avoids environmentally sensitive zones or unauthorized areas.",
    airQualityConsideration:
      aqi !== null
        ? `Current regional AQI is ${aqi}. Suitable for light outdoor community coordination with standard precautions.`
        : "Live AQI unavailable; verify local conditions before outdoor exertion.",
    safetyChecklist: [
      "Meet only at designated public entrances",
      "No open burning or wood-burning campfires",
      "Share approximate area publicly; keep personal addresses private",
    ],
  };
}
