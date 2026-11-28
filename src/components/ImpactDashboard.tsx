"use client";

import React, { useEffect, useState } from "react";
import { Calculator, Leaf, Trees, Users } from "lucide-react";

interface ImpactLog {
  id: string;
  activity_type: string;
  title: string;
  participants_count: number;
  distance_km: number;
  co2_avoided_kg: number;
  fuel_saved_liters: number;
  trips_avoided: number;
  formula_summary: string;
  created_at: string;
}

interface ImpactData {
  individual: {
    total_activities: number;
    total_co2_kg: number;
    total_fuel_liters: number;
    total_trips_avoided: number;
  } | null;
  community: {
    total_activities: number;
    total_participants: number;
    total_co2_kg: number;
    total_fuel_liters: number;
    total_trips_avoided: number;
  };
  recentLogs: ImpactLog[];
  assumptions: string[];
}

interface ImpactDashboardProps {
  isAuthenticated: boolean;
  onRequireAuth: () => void;
}

export function ImpactDashboard({
  isAuthenticated,
  onRequireAuth,
}: ImpactDashboardProps) {
  const [data, setData] = useState<ImpactData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activityType, setActivityType] = useState("shared_travel");
  const [title, setTitle] = useState("");
  const [participantsCount, setParticipantsCount] = useState(3);
  const [distanceKm, setDistanceKm] = useState(12);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refreshImpact() {
    const res = await fetch("/api/impact");
    const json = await res.json();
    setData(json);
    setLoading(false);
  }

  useEffect(() => {
    let cancelled = false;
    fetch("/api/impact")
      .then((res) => res.json())
      .then((json) => {
        if (!cancelled) {
          setData(json);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  async function handleLogSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/impact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activityType,
          title,
          participantsCount: Number(participantsCount),
          distanceKm: Number(distanceKm),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to log impact");
      setTitle("");
      await refreshImpact();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to log activity");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading && !data) {
    return (
      <div role="status" className="rounded-2xl border border-[#dce7dc] bg-white p-6 text-sm text-[#5c7262]">
        Loading environmental impact metrics...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-[#dce7dc] bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 mb-3">
            <Leaf className="h-5 w-5 text-[#14532d]" />
            <h2 className="text-base font-semibold">Individual Impact</h2>
          </div>
          {data?.individual ? (
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-[#f4f8f4] p-3">
                <p className="text-[#5c7262]">Completed Activities</p>
                <p className="text-xl font-bold text-[#14532d]">
                  {data.individual.total_activities}
                </p>
              </div>
              <div className="rounded-xl bg-[#f4f8f4] p-3">
                <p className="text-[#5c7262]">Est. CO2 Avoided</p>
                <p className="text-xl font-bold text-[#14532d]">
                  {data.individual.total_co2_kg.toFixed(1)} kg
                </p>
              </div>
              <div className="rounded-xl bg-[#f4f8f4] p-3">
                <p className="text-[#5c7262]">Est. Fuel Saved</p>
                <p className="text-xl font-bold text-[#14532d]">
                  {data.individual.total_fuel_liters.toFixed(1)} L
                </p>
              </div>
              <div className="rounded-xl bg-[#f4f8f4] p-3">
                <p className="text-[#5c7262]">Est. Trips Avoided</p>
                <p className="text-xl font-bold text-[#14532d]">
                  {data.individual.total_trips_avoided.toFixed(1)}
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-[#f7faf7] p-4 text-xs text-[#5c7262]">
              Sign in to view and log your personal eligible activities and shared journeys.
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-[#dce7dc] bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 mb-3">
            <Users className="h-5 w-5 text-[#14532d]" />
            <h2 className="text-base font-semibold">Community Collective Impact</h2>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-[#eef7ef] p-3">
              <p className="text-[#4b6352]">Logged Activities</p>
              <p className="text-xl font-bold text-[#14532d]">
                {data?.community.total_activities ?? 0}
              </p>
            </div>
            <div className="rounded-xl bg-[#eef7ef] p-3">
              <p className="text-[#4b6352]">Total Participants</p>
              <p className="text-xl font-bold text-[#14532d]">
                {data?.community.total_participants ?? 0}
              </p>
            </div>
            <div className="rounded-xl bg-[#eef7ef] p-3">
              <p className="text-[#4b6352]">Est. Collective CO2</p>
              <p className="text-xl font-bold text-[#14532d]">
                {(data?.community.total_co2_kg ?? 0).toFixed(1)} kg
              </p>
            </div>
            <div className="rounded-xl bg-[#eef7ef] p-3">
              <p className="text-[#4b6352]">Est. Trips Avoided</p>
              <p className="text-xl font-bold text-[#14532d]">
                {(data?.community.total_trips_avoided ?? 0).toFixed(1)}
              </p>
            </div>
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-[#dce7dc] bg-white p-5 shadow-xs">
        <h3 className="flex items-center gap-2 text-sm font-semibold mb-3">
          <Trees className="h-4 w-4 text-[#14532d]" />
          Log Completed Eligible Activity or Shared Journey
        </h3>
        {error && (
          <div role="alert" className="mb-3 rounded-lg bg-red-50 p-2.5 text-xs text-red-700">
            {error}
          </div>
        )}
        <form onSubmit={handleLogSubmit} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <select
            aria-label="Activity type"
            value={activityType}
            onChange={(e) => setActivityType(e.target.value)}
            className="rounded-xl border border-[#dce7dc] px-3 py-2 text-xs bg-white"
          >
            <option value="shared_travel">Shared Travel</option>
            <option value="coordinated_shopping">Coordinated Shopping</option>
            <option value="cleanup_drive">Cleanup Drive</option>
            <option value="tree_planting">Tree Planting</option>
            <option value="awareness_event">Awareness Event</option>
          </select>
          <input
            type="text"
            required
            placeholder="Activity title (e.g., Campus Metro Group)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="sm:col-span-2 rounded-xl border border-[#dce7dc] px-3 py-2 text-xs"
          />
          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              max={200}
              aria-label="Participants"
              value={participantsCount}
              onChange={(e) => setParticipantsCount(Number(e.target.value))}
              className="w-20 rounded-xl border border-[#dce7dc] px-2.5 py-2 text-xs"
              title="Participants"
            />
            <input
              type="number"
              min={0}
              max={500}
              aria-label="Distance km"
              value={distanceKm}
              onChange={(e) => setDistanceKm(Number(e.target.value))}
              className="w-20 rounded-xl border border-[#dce7dc] px-2.5 py-2 text-xs"
              title="Distance (km)"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="sm:col-span-4 rounded-xl bg-[#14532d] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
          >
            {submitting ? "Calculating & Saving..." : "Log Impact with Transparent Formula"}
          </button>
        </form>
      </section>

      <section className="rounded-2xl border border-[#dce7dc] bg-white p-5 shadow-xs space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Calculator className="h-4 w-4 text-[#14532d]" />
          Calculation Transparency &amp; Assumptions
        </h3>
        <ul className="list-disc pl-5 text-xs text-[#4b6352] space-y-1">
          {(data?.assumptions ?? []).map((a, idx) => (
            <li key={idx}>{a}</li>
          ))}
        </ul>

        {data?.recentLogs && data.recentLogs.length > 0 && (
          <div className="pt-2 space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-[#5c7262]">
              Recent Verified Calculations
            </h4>
            {data.recentLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-[#e5efe5] bg-[#f9fbf9] p-3 text-xs"
              >
                <div className="flex justify-between font-semibold text-[#122117]">
                  <span>{log.title}</span>
                  <span className="text-[#14532d]">{log.co2_avoided_kg} kg CO2</span>
                </div>
                <p className="mt-1 text-[11px] text-[#5c7262]">
                  Formula: {log.formula_summary}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
