import {
  assertEligibleForSharedTravel,
  hashPassword,
  roundApproxCoordinate,
  verifyPassword,
} from "@/lib/auth";
import { hashCacheInput } from "@/lib/cache";
import {
  classifyAqi,
  classifyFogRisk,
  selectSafeRecommendedRoute,
  type EvaluatedRoute,
} from "@/lib/environmental-client";
import { calculateTransparentImpact } from "@/lib/impact-calculator";

describe("Environmental classification & safety-first routing", () => {
  it("classifies AQI categories accurately", () => {
    expect(classifyAqi(35)).toBe("Good");
    expect(classifyAqi(85)).toBe("Moderate");
    expect(classifyAqi(180)).toBe("Unhealthy");
    expect(classifyAqi(null)).toBe("Unavailable");
  });

  it("classifies fog risk independently from AQI", () => {
    expect(classifyFogRisk(300, 45)).toBe("High");
    expect(classifyFogRisk(1200, 3)).toBe("Moderate");
    expect(classifyFogRisk(8000, 0)).toBe("Low");
  });

  it("never recommends a visibility-hazardous route merely for lower AQI", () => {
    const routes: EvaluatedRoute[] = [
      {
        id: "route-hazardous",
        preference: "Cleaner-air",
        distanceKm: 8,
        durationMinutes: 18,
        estimatedAqi: 40,
        visibilityMeters: 250,
        visibilityHazard: true,
        safetyWarning: "Visibility hazard",
        geometry: [],
      },
      {
        id: "route-safe",
        preference: "Balanced",
        distanceKm: 9,
        durationMinutes: 20,
        estimatedAqi: 95,
        visibilityMeters: 3500,
        visibilityHazard: false,
        safetyWarning: null,
        geometry: [],
      },
    ];

    const res = selectSafeRecommendedRoute(routes);
    expect(res.recommendedRouteId).toBe("route-safe");
    expect(res.safetyPriorityApplied).toBe(true);
  });
});

describe("Community safety, privacy & auth", () => {
  it("blocks minor_restricted accounts from shared_travel", () => {
    expect(() =>
      assertEligibleForSharedTravel({
        id: "u1",
        name: "Minor User",
        email: "m@example.com",
        role: "member",
        ageGroup: "minor_restricted",
        verified: true,
        communityCode: "DELHI",
      })
    ).toThrow("Age restriction");
  });

  it("blocks unverified accounts from shared_travel", () => {
    expect(() =>
      assertEligibleForSharedTravel({
        id: "u2",
        name: "Unverified Adult",
        email: "u@example.com",
        role: "member",
        ageGroup: "adult_18_plus",
        verified: false,
        communityCode: null,
      })
    ).toThrow("Verification required");
  });

  it("rounds coordinates to approximate ~1km precision", () => {
    expect(roundApproxCoordinate(28.613945)).toBe(28.61);
    expect(roundApproxCoordinate(77.209021)).toBe(77.21);
  });

  it("hashes and verifies passwords with scrypt", () => {
    const hash = hashPassword("SecretPass123!");
    expect(verifyPassword("SecretPass123!", hash)).toBe(true);
    expect(verifyPassword("WrongPass", hash)).toBe(false);
  });
});

describe("Impact calculator & AI cache hashing", () => {
  it("applies conservative 0.65 car-replacement factor for shared travel", () => {
    const res = calculateTransparentImpact({
      activityType: "shared_travel",
      participantsCount: 3,
      distanceKm: 10,
    });
    // (3 - 1) * 0.65 = 1.3 solo trips avoided; 1.3 * 10 * 0.192 = 2.496 -> 2.5
    expect(res.tripsAvoided).toBe(1.3);
    expect(res.co2AvoidedKg).toBe(2.5);
  });

  it("does not invent CO2 savings for awareness events", () => {
    const res = calculateTransparentImpact({
      activityType: "awareness_event",
      participantsCount: 25,
      distanceKm: 0,
    });
    expect(res.co2AvoidedKg).toBe(0);
  });

  it("produces deterministic cache keys regardless of key order or casing", () => {
    const k1 = hashCacheInput({ a: "Hello", b: 12 });
    const k2 = hashCacheInput({ b: 12, a: "hello" });
    expect(k1).toBe(k2);
  });
});
