export interface Coordinates {
  lat: number;
  lng: number;
}

export type AqiCategory =
  | "Good"
  | "Moderate"
  | "Sensitive"
  | "Unhealthy"
  | "Very Unhealthy"
  | "Hazardous";

export interface EnvironmentalSnapshot {
  locationName: string;
  coordinates: Coordinates;
  aqi: number;
  category: AqiCategory;
  pm25: number;
  pm10: number;
  visibilityMeters: number;
  fogRisk: "Low" | "Moderate" | "High";
  windSpeedKmh: number;
  updatedAt: string;
  source: string;
}

export interface RouteComparisonOption {
  id: string;
  label: string;
  mode: "walking" | "cycling" | "transit" | "carpool";
  distanceKm: number;
  durationMinutes: number;
  averageAqi: number;
  exposureScore: number;
  geometry: Coordinates[];
}

export type CommunityPostType =
  | "environmental_report"
  | "community_activity"
  | "shared_travel";

export interface CommunityItem {
  id: string;
  type: CommunityPostType;
  title: string;
  description: string;
  coordinates: Coordinates;
  areaName: string;
  scheduledAt?: string;
  participantsCount: number;
  verified: boolean;
  createdAt: string;
}

export interface BreatheAiGuidance {
  summary: string;
  healthAdvice: string[];
  routeRecommendation: string;
  dataCitations: string[];
  generatedAt: string;
}

export interface ImpactEstimate {
  eligibleActivitiesCount: number;
  sharedJourneysCount: number;
  estimatedCo2SavedKg: number;
  estimatedPm25AvoidedGrams: number;
  greenPoints: number;
  methodologyNote: string;
}
