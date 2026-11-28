export type ImpactActivityType =
  | "cleanup_drive"
  | "tree_planting"
  | "coordinated_shopping"
  | "shared_travel"
  | "awareness_event";

export interface ImpactCalculationInput {
  activityType: ImpactActivityType;
  participantsCount: number;
  distanceKm: number;
}

export interface ImpactCalculationResult {
  co2AvoidedKg: number;
  fuelSavedLiters: number;
  tripsAvoided: number;
  formulaSummary: string;
}

const AVG_PASSENGER_CAR_CO2_KG_PER_KM = 0.192;
const AVG_FUEL_LITERS_PER_KM = 0.08;
const SHARED_TRAVEL_CAR_REPLACEMENT_FACTOR = 0.65;
const SHOPPING_CAR_REPLACEMENT_FACTOR = 0.55;

export function calculateTransparentImpact(
  input: ImpactCalculationInput
): ImpactCalculationResult {
  const participants = Math.max(1, input.participantsCount);
  const distanceKm = Math.max(0, input.distanceKm);

  switch (input.activityType) {
    case "shared_travel": {
      if (participants < 2 || distanceKm <= 0) {
        return {
          co2AvoidedKg: 0,
          fuelSavedLiters: 0,
          tripsAvoided: 0,
          formulaSummary:
            "Shared travel requires at least 2 participants and positive distance.",
        };
      }
      // Conservative: assumes only 65% of additional riders would otherwise drive solo
      const soloTripsReplaced =
        (participants - 1) * SHARED_TRAVEL_CAR_REPLACEMENT_FACTOR;
      const co2AvoidedKg = Number(
        (soloTripsReplaced * distanceKm * AVG_PASSENGER_CAR_CO2_KG_PER_KM).toFixed(2)
      );
      const fuelSavedLiters = Number(
        (soloTripsReplaced * distanceKm * AVG_FUEL_LITERS_PER_KM).toFixed(2)
      );
      return {
        co2AvoidedKg,
        fuelSavedLiters,
        tripsAvoided: Number(soloTripsReplaced.toFixed(2)),
        formulaSummary: `(${participants - 1} extra riders × 0.65 car-replacement factor) × ${distanceKm} km × 0.192 kg CO2/km`,
      };
    }

    case "coordinated_shopping": {
      const effectiveKm = distanceKm > 0 ? distanceKm : 4;
      const extraPeople = Math.max(1, participants - 1);
      const tripsAvoided = Number(
        (extraPeople * SHOPPING_CAR_REPLACEMENT_FACTOR).toFixed(2)
      );
      const co2AvoidedKg = Number(
        (tripsAvoided * effectiveKm * AVG_PASSENGER_CAR_CO2_KG_PER_KM).toFixed(2)
      );
      const fuelSavedLiters = Number(
        (tripsAvoided * effectiveKm * AVG_FUEL_LITERS_PER_KM).toFixed(2)
      );
      return {
        co2AvoidedKg,
        fuelSavedLiters,
        tripsAvoided,
        formulaSummary: `(${extraPeople} combined list(s) × 0.55 trip-replacement factor) × ${effectiveKm} km × 0.192 kg CO2/km`,
      };
    }

    case "tree_planting": {
      // Conservative first-year sapling sequestration estimate (0.5 kg/sapling/year)
      const co2AvoidedKg = Number((participants * 0.5).toFixed(2));
      return {
        co2AvoidedKg,
        fuelSavedLiters: 0,
        tripsAvoided: 0,
        formulaSummary: `${participants} sapling(s) × 0.5 kg CO2/yr conservative first-year survival-adjusted estimate`,
      };
    }

    case "cleanup_drive": {
      const co2AvoidedKg = Number((participants * 1.2).toFixed(2));
      return {
        co2AvoidedKg,
        fuelSavedLiters: 0,
        tripsAvoided: 0,
        formulaSummary: `${participants} participant(s) × 1.2 kg CO2e estimated waste-diversion impact`,
      };
    }

    case "awareness_event":
    default:
      return {
        co2AvoidedKg: 0,
        fuelSavedLiters: 0,
        tripsAvoided: 0,
        formulaSummary:
          "Awareness event tracked for community participation; direct tailpipe CO2 reduction is not assumed.",
      };
  }
}

export const IMPACT_METHODOLOGY_ASSUMPTIONS = [
  "Passenger vehicle baseline: 0.192 kg CO2/km and 0.08 L fuel/km.",
  "Shared travel applies a 0.65 car-replacement factor (does not assume every rider would have driven alone).",
  "Coordinated shopping applies a 0.55 trip-replacement factor across combined errands.",
  "Tree-planting uses a conservative 0.5 kg CO2/year first-year estimate rather than mature-tree claims.",
];
