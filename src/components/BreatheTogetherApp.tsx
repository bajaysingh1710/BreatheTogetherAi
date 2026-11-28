"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import {
  AlertTriangle,
  Bot,
  Camera,
  CheckCircle2,
  Clock,
  CloudFog,
  Compass,
  Flag,
  Home,
  Leaf,
  LogOut,
  MapPin,
  Navigation,
  Pencil,
  Plus,
  Route,
  Search,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
  Wind,
} from "lucide-react";
import { AqiGauge } from "./AqiGauge";
import { AuthModal, type ClientAuthUser } from "./AuthModal";
import { BreatheAiPanel } from "./BreatheAiPanel";
import { ImpactDashboard } from "./ImpactDashboard";
import type {
  EnvironmentalIntelligenceResponse,
  RouteComparisonResult,
} from "@/lib/environmental-client";
import type {
  MapCommunityPostItem,
  MapReportItem,
} from "./LeafletMapClient";
import type { Coordinates } from "@/types";

const LeafletMap = dynamic(() => import("./LeafletMapClient"), {
  ssr: false,
  loading: () => (
    <div className="h-[380px] w-full rounded-2xl border border-[#dce7dc] bg-[#eef4ee] flex items-center justify-center text-xs text-[#4b6352]">
      Loading interactive map...
    </div>
  ),
});

type ActiveTab = "home" | "env-map" | "community" | "breathe-ai" | "impact";

interface CommunityPost extends MapCommunityPostItem {
  is_owner?: boolean;
  can_moderate?: boolean;
  author_verified: boolean;
  expires_at: string;
  status: string;
  user_interested: boolean;
  image_data_url?: string | null;
}

interface CommunityReport extends MapReportItem {
  is_owner?: boolean;
  can_moderate?: boolean;
}

interface CommunityMatch {
  id: string;
  matchType: string;
  title: string;
  explanation: string;
  areaName: string;
}

interface MeetupSuggestion {
  venueType: string;
  rationale: string;
  airQualityConsideration: string;
  safetyChecklist: string[];
}

const CITY_PRESETS = [
  { name: "New Delhi, India", lat: 28.6139, lng: 77.209 },
  { name: "Bengaluru, India", lat: 12.9716, lng: 77.5946 },
  { name: "London, UK", lat: 51.5074, lng: -0.1278 },
  { name: "San Francisco, USA", lat: 37.7749, lng: -122.4194 },
];

export function BreatheTogetherApp() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("home");
  const [user, setUser] = useState<ClientAuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  // Location state (default New Delhi, never auto-prompts geolocation)
  const [locationName, setLocationName] = useState("New Delhi, India");
  const [coordinates, setCoordinates] = useState<Coordinates>({
    lat: 28.6139,
    lng: 77.209,
  });
  const [locationQuery, setLocationQuery] = useState("");

  // Environmental intelligence
  const [envData, setEnvData] =
    useState<EnvironmentalIntelligenceResponse | null>(null);
  const [envLoading, setEnvLoading] = useState(true);
  const [envError, setEnvError] = useState<string | null>(null);
  const [mapLayer, setMapLayer] = useState<"aqi" | "fog">("aqi");
  const [showReportsOnMap, setShowReportsOnMap] = useState(true);

  // Community reports
  const [reports, setReports] = useState<CommunityReport[]>([]);
  const [reportType, setReportType] = useState("smoke");
  const [reportSeverity, setReportSeverity] = useState("moderate");
  const [reportDesc, setReportDesc] = useState("");
  const [reportMsg, setReportMsg] = useState<string | null>(null);

  // Route comparison
  const [routeOrigin, setRouteOrigin] = useState("Connaught Place, Delhi");
  const [routeDest, setRouteDest] = useState("India Gate, Delhi");
  const [routeResult, setRouteResult] = useState<RouteComparisonResult | null>(
    null
  );
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  // Community network
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [matches, setMatches] = useState<CommunityMatch[]>([]);
  const [meetupSuggestion, setMeetupSuggestion] =
    useState<MeetupSuggestion | null>(null);
  const [postCategory, setPostCategory] = useState("environmental_activity");
  const [postTitle, setPostTitle] = useState("");
  const [postDesc, setPostDesc] = useState("");
  const [postImageDataUrl, setPostImageDataUrl] = useState<string | null>(null);
  const [postExpiryHours, setPostExpiryHours] = useState(72);
  const [postError, setPostError] = useState<string | null>(null);
  const [postSuccess, setPostSuccess] = useState<string | null>(null);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");

  const loadCommunity = useCallback(
    async (cat: string, lat: number, lng: number) => {
      try {
        const url =
          cat === "all"
            ? "/api/community"
            : `/api/community?category=${encodeURIComponent(cat)}`;
        const [postsRes, matchRes] = await Promise.all([
          fetch(url),
          fetch(`/api/community/match?lat=${lat}&lng=${lng}`),
        ]);
        const postsJson = await postsRes.json();
        const matchJson = await matchRes.json();
        if (Array.isArray(postsJson.posts)) setPosts(postsJson.posts);
        if (Array.isArray(matchJson.matches)) setMatches(matchJson.matches);
        if (matchJson.meetupSuggestion)
          setMeetupSuggestion(matchJson.meetupSuggestion);
      } catch {
        // ignore
      }
    },
    []
  );

  const loadEnvironment = useCallback(
    async (opts: { q?: string; lat?: number; lng?: number; name?: string }) => {
      setEnvLoading(true);
      setEnvError(null);
      try {
        const params = new URLSearchParams();
        if (opts.q) {
          params.set("q", opts.q);
        } else if (opts.lat !== undefined && opts.lng !== undefined) {
          params.set("lat", String(opts.lat));
          params.set("lng", String(opts.lng));
          if (opts.name) params.set("name", opts.name);
        }
        const res = await fetch(`/api/environment?${params.toString()}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Failed to fetch live data");
        setEnvData(json);
        setLocationName(json.locationName);
        setCoordinates(json.coordinates);
        void loadCommunity(
          categoryFilter,
          json.coordinates.lat,
          json.coordinates.lng
        );
      } catch (err) {
        setEnvError(
          err instanceof Error
            ? err.message
            : "Live environmental provider unavailable"
        );
      } finally {
        setEnvLoading(false);
      }
    },
    [categoryFilter, loadCommunity]
  );

  const loadReports = useCallback(async () => {
    try {
      const res = await fetch("/api/reports");
      const json = await res.json();
      if (Array.isArray(json.reports)) setReports(json.reports);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      fetch("/api/auth/me").then((r) => r.json()).catch(() => ({})),
      fetch("/api/environment?lat=28.6139&lng=77.209&name=New%20Delhi%2C%20India")
        .then(async (r) => ({ ok: r.ok, data: await r.json() }))
        .catch(() => ({ ok: false, data: null })),
      fetch("/api/reports").then((r) => r.json()).catch(() => ({})),
      fetch("/api/community").then((r) => r.json()).catch(() => ({})),
      fetch("/api/community/match?lat=28.6139&lng=77.209")
        .then((r) => r.json())
        .catch(() => ({})),
    ]).then(([authJson, envRes, repJson, postJson, matchJson]) => {
      if (cancelled) return;
      if (authJson?.user) setUser(authJson.user);
      if (envRes.ok && envRes.data) {
        setEnvData(envRes.data);
        setLocationName(envRes.data.locationName);
        setCoordinates(envRes.data.coordinates);
      } else {
        setEnvError(
          envRes.data?.error ?? "Live environmental provider unavailable"
        );
      }
      setEnvLoading(false);
      if (Array.isArray(repJson?.reports)) setReports(repJson.reports);
      if (Array.isArray(postJson?.posts)) setPosts(postJson.posts);
      if (Array.isArray(matchJson?.matches)) setMatches(matchJson.matches);
      if (matchJson?.meetupSuggestion)
        setMeetupSuggestion(matchJson.meetupSuggestion);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    void loadReports();
    void loadCommunity(categoryFilter, coordinates.lat, coordinates.lng);
  }

  function handleUseMyLocation() {
    if (!navigator.geolocation) {
      setEnvError("Geolocation is not supported by your browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void loadEnvironment({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          name: "My Current Area",
        });
      },
      () => {
        setEnvError(
          "Location permission declined. You can search any city manually."
        );
      }
    );
  }

  async function handleReportSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    setReportMsg(null);
    const res = await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reportType,
        severity: reportSeverity,
        description: reportDesc,
        lat: coordinates.lat,
        lng: coordinates.lng,
        areaName: locationName,
        expiryHours: 6,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setReportDesc("");
      setReportMsg("Community observation added (expires in 6 hours).");
      void loadReports();
    } else {
      setReportMsg(json.error ?? "Unable to submit observation.");
    }
  }

  async function handleFlagReport(reportId: string) {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    await fetch("/api/reports", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reportId,
        reason: "Inaccurate or inappropriate observation",
      }),
    });
    void loadReports();
  }

  async function handleDeleteReport(reportId: string) {
    await fetch(`/api/reports?id=${encodeURIComponent(reportId)}`, {
      method: "DELETE",
    });
    void loadReports();
  }

  async function handleCompareRoutes(e: React.FormEvent) {
    e.preventDefault();
    setRouteLoading(true);
    setRouteError(null);
    try {
      const res = await fetch("/api/routes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          origin: routeOrigin,
          destination: routeDest,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Route comparison failed");
      setRouteResult(json);
    } catch (err) {
      setRouteError(
        err instanceof Error ? err.message : "Could not compare routes"
      );
    } finally {
      setRouteLoading(false);
    }
  }

  function handlePostImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setPostError("Please upload a PNG, JPEG, or WebP image.");
      return;
    }
    if (file.size > 300_000) {
      setPostError("Community post image must be under 300 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPostImageDataUrl(String(reader.result ?? ""));
      setPostError(null);
    };
    reader.readAsDataURL(file);
  }

  async function handleCreatePost(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    setPostError(null);
    setPostSuccess(null);
    const res = await fetch("/api/community", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: postCategory,
        title: postTitle,
        description: postDesc,
        lat: coordinates.lat,
        lng: coordinates.lng,
        areaName: locationName,
        expiryHours: postExpiryHours,
        imageDataUrl: postImageDataUrl ?? undefined,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setPostTitle("");
      setPostDesc("");
      setPostImageDataUrl(null);
      setPostSuccess(
        "Published to Community Map with approximate ~1km location privacy."
      );
      void loadCommunity(categoryFilter, coordinates.lat, coordinates.lng);
    } else {
      setPostError(json.error ?? "Could not publish post");
    }
  }

  async function handleSavePostEdit(postId: string) {
    const res = await fetch(`/api/community/${postId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update",
        title: editTitle,
        description: editDesc,
      }),
    });
    if (res.ok) {
      setEditingPostId(null);
      void loadCommunity(categoryFilter, coordinates.lat, coordinates.lng);
    } else {
      const json = await res.json();
      setPostError(json.error ?? "Unable to update post");
    }
  }

  async function handleCompleteAndLogImpact(post: CommunityPost) {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    const activityType =
      post.category === "shared_travel"
        ? "shared_travel"
        : post.category === "request_offer"
          ? "coordinated_shopping"
          : post.category === "community_event"
            ? "awareness_event"
            : "cleanup_drive";

    const res = await fetch("/api/impact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        activityType,
        title: post.title,
        participantsCount: Math.max(2, post.interest_count + 1),
        distanceKm: activityType === "shared_travel" ? 10 : 4,
        postId: post.id,
      }),
    });
    if (res.ok) {
      setPostSuccess(`Logged "${post.title}" to Environmental Impact Tracker!`);
      void loadCommunity(categoryFilter, coordinates.lat, coordinates.lng);
    }
  }

  async function handleToggleInterest(postId: string) {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    const res = await fetch(`/api/community/${postId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "interest" }),
    });
    if (!res.ok) {
      const json = await res.json();
      setPostError(json.error ?? "Action restricted");
      return;
    }
    void loadCommunity(categoryFilter, coordinates.lat, coordinates.lng);
  }

  async function handleFlagPost(postId: string) {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    await fetch(`/api/community/${postId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "flag",
        reason: "Community moderation review requested",
      }),
    });
    void loadCommunity(categoryFilter, coordinates.lat, coordinates.lng);
  }

  async function handleDeletePost(postId: string) {
    await fetch(`/api/community/${postId}`, { method: "DELETE" });
    void loadCommunity(categoryFilter, coordinates.lat, coordinates.lng);
  }

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "home", label: "Home", icon: Home },
    { id: "env-map", label: "Env Map", icon: Compass },
    { id: "community", label: "Community", icon: Users },
    { id: "breathe-ai", label: "Breathe AI", icon: Bot },
    { id: "impact", label: "Impact", icon: Leaf },
  ];

  return (
    <div className="min-h-screen flex flex-col pb-20 md:pb-8">
      {/* Top Navigation Header */}
      <header className="sticky top-0 z-30 border-b border-[#dce7dc] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#14532d] text-white">
              <Leaf className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-[#122117]">
                BreatheTogether AI
              </h1>
              <p className="text-[11px] text-[#5c7262]">
                Environmental Intelligence &amp; Community Action
              </p>
            </div>
          </div>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-1 rounded-xl bg-[#eef4ee] p-1"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-pressed={active}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-[#14532d] text-white shadow-xs"
                      : "text-[#35523e] hover:bg-white/70"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            {user ? (
              <div className="flex items-center gap-2 rounded-xl border border-[#dce7dc] bg-[#f7faf7] px-3 py-1.5 text-xs">
                <UserCheck className="h-3.5 w-3.5 text-[#16a34a]" />
                <span className="font-medium max-w-[130px] truncate">
                  {user.name}
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Sign out"
                  className="text-[#5c7262] hover:text-red-700"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="rounded-xl bg-[#14532d] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
              >
                Sign In
              </button>
            )}
          </div>
        </div>

        {/* Location Bar */}
        <div className="border-t border-[#ebf2eb] bg-[#f7faf7]">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2">
            <div className="flex items-center gap-2 text-xs text-[#35523e]">
              <MapPin className="h-3.5 w-3.5 text-[#14532d]" />
              <span className="font-semibold">{locationName}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (locationQuery.trim()) {
                    void loadEnvironment({ q: locationQuery.trim() });
                  }
                }}
                className="flex items-center gap-1"
              >
                <input
                  type="text"
                  aria-label="Search city or area"
                  placeholder="Search city..."
                  value={locationQuery}
                  onChange={(e) => setLocationQuery(e.target.value)}
                  className="w-36 sm:w-44 rounded-lg border border-[#dce7dc] bg-white px-2.5 py-1 text-xs focus:border-[#14532d] focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Search location"
                  className="rounded-lg border border-[#dce7dc] bg-white p-1.5 text-[#14532d] hover:bg-[#eef4ee]"
                >
                  <Search className="h-3.5 w-3.5" />
                </button>
              </form>

              <button
                type="button"
                onClick={handleUseMyLocation}
                className="inline-flex items-center gap-1 rounded-lg border border-[#dce7dc] bg-white px-2.5 py-1 text-xs font-medium text-[#14532d] hover:bg-[#eef4ee]"
              >
                <Navigation className="h-3 w-3" />
                <span className="hidden sm:inline">Use My Location</span>
              </button>

              <select
                aria-label="Quick city preset"
                value=""
                onChange={(e) => {
                  const preset = CITY_PRESETS.find(
                    (c) => c.name === e.target.value
                  );
                  if (preset) {
                    void loadEnvironment({
                      lat: preset.lat,
                      lng: preset.lng,
                      name: preset.name,
                    });
                  }
                }}
                className="rounded-lg border border-[#dce7dc] bg-white px-2 py-1 text-xs text-[#35523e]"
              >
                <option value="" disabled>
                  Presets
                </option>
                {CITY_PRESETS.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        {envError && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
          >
            {envError}
          </div>
        )}

        {/* HOME DASHBOARD */}
        {activeTab === "home" && (
          <div className="space-y-6">
            {/* Proactive Alerts computed from live AQI, Fog & Observations */}
            {((envData?.airQuality.aqi !== null &&
              envData?.airQuality.aqi !== undefined &&
              envData.airQuality.aqi > 150) ||
              envData?.fogAndVisibility.fogRisk === "High" ||
              reports.length > 0) && (
              <section
                aria-label="Proactive environmental alerts"
                className="rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-xs text-amber-900 space-y-1"
              >
                <p className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-4 w-4 text-amber-700" />
                  Active Environmental &amp; Safety Alerts
                </p>
                <ul className="list-disc pl-5 space-y-0.5 text-amber-800">
                  {envData?.airQuality.aqi !== null &&
                    envData?.airQuality.aqi !== undefined &&
                    envData.airQuality.aqi > 150 && (
                      <li>
                        Regional AQI is {envData.airQuality.aqi} (
                        {envData.airQuality.category}). Reduce prolonged outdoor
                        exertion.
                      </li>
                    )}
                  {envData?.fogAndVisibility.fogRisk === "High" && (
                    <li>
                      High fog/low visibility (
                      {envData.fogAndVisibility.visibilityMeters}m). Prioritize
                      road safety over minor route AQI differences.
                    </li>
                  )}
                  {reports.length > 0 && (
                    <li>
                      {reports.length} active community observation(s) reported
                      near {locationName}.
                    </li>
                  )}
                </ul>
              </section>
            )}

            <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Air Quality Card (Purio-inspired) */}
              <article className="lg:col-span-2 rounded-2xl border border-[#dce7dc] bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-semibold text-[#14532d]">
                    Live Air Quality Summary
                  </h2>
                  <span className="text-[11px] text-[#5c7262]">
                    {envData?.airQuality.source ?? "Open-Meteo"}
                  </span>
                </div>

                {envLoading && !envData ? (
                  <p role="status" className="text-xs text-[#5c7262] py-8">
                    Fetching live environmental data...
                  </p>
                ) : (
                  <AqiGauge
                    aqi={envData?.airQuality.aqi ?? null}
                    category={envData?.airQuality.category ?? "Unavailable"}
                    pm25={envData?.airQuality.pm25 ?? null}
                    pm10={envData?.airQuality.pm10 ?? null}
                  />
                )}

                <p className="mt-3 text-[11px] text-[#5c7262]">
                  {envData?.airQuality.measurementType} · Updated{" "}
                  {envData?.airQuality.updatedAt
                    ? new Date(envData.airQuality.updatedAt).toLocaleTimeString()
                    : "—"}
                </p>
              </article>

              {/* Separate Fog & Visibility Card */}
              <article className="rounded-2xl border border-[#dce7dc] bg-white p-5 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[#14532d]">
                      <CloudFog className="h-4 w-4" />
                      Fog &amp; Visibility
                    </h2>
                    <span className="rounded-full bg-[#eef4ee] px-2 py-0.5 text-[11px] font-semibold text-[#14532d]">
                      {envData?.fogAndVisibility.fogRisk ?? "—"} Risk
                    </span>
                  </div>
                  <p className="text-2xl font-bold text-[#122117]">
                    {envData?.fogAndVisibility.visibilityMeters !== null &&
                    envData?.fogAndVisibility.visibilityMeters !== undefined
                      ? `${(
                          envData.fogAndVisibility.visibilityMeters / 1000
                        ).toFixed(1)} km`
                      : "N/A"}
                  </p>
                  <p className="text-xs text-[#5c7262] mt-1">
                    {envData?.fogAndVisibility.weatherSummary} · Humidity{" "}
                    {envData?.fogAndVisibility.humidityPercent ?? "—"}%
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#ebf2eb] pt-3 text-xs text-[#4b6352]">
                  <span className="flex items-center gap-1">
                    <Wind className="h-3.5 w-3.5" />
                    Wind {envData?.fogAndVisibility.windSpeedKmh ?? "—"} km/h
                  </span>
                  <span className="text-[10px] text-[#5c7262]">
                    Separate from AQI
                  </span>
                </div>
              </article>
            </section>

            {/* 12-Hour Live AQI & Visibility Forecast (Purio-inspired) */}
            {envData?.hourlyForecast && envData.hourlyForecast.length > 0 && (
              <section className="rounded-2xl border border-[#dce7dc] bg-white p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[#14532d]">
                    <Clock className="h-4 w-4" />
                    12-Hour Air Quality &amp; Visibility Forecast
                  </h2>
                  <span className="text-[11px] text-[#5c7262]">
                    Open-Meteo Hourly Model
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-12 gap-2">
                  {envData.hourlyForecast.map((hr) => (
                    <div
                      key={hr.time}
                      className="rounded-xl border border-[#e6efe6] bg-[#f8fbf8] p-2 text-center text-[11px]"
                    >
                      <p className="font-medium text-[#5c7262]">
                        {hr.time.slice(11, 16)}
                      </p>
                      <p className="mt-1 font-bold text-[#122117]">
                        {hr.aqi ?? "—"}
                      </p>
                      <p className="text-[10px] text-[#5c7262]">AQI</p>
                      <p className="mt-1 text-[10px] text-[#35523e]">
                        {hr.visibilityMeters !== null
                          ? `${(hr.visibilityMeters / 1000).toFixed(1)}km`
                          : "—"}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Quick Actions & Highlights */}
            <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-2xl border border-[#dce7dc] bg-white p-5 shadow-xs space-y-2">
                <h3 className="text-sm font-semibold text-[#122117]">
                  Safer Travel &amp; Routes
                </h3>
                <p className="text-xs text-[#5c7262]">
                  Compare up to 3 routes balancing distance, regional AQI, and
                  fog visibility hazards.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab("env-map")}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-[#14532d] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
                >
                  <Route className="h-3.5 w-3.5" />
                  Open Environmental Map
                </button>
              </div>

              <div className="rounded-2xl border border-[#dce7dc] bg-white p-5 shadow-xs space-y-2">
                <h3 className="text-sm font-semibold text-[#122117]">
                  Community Highlights ({posts.length})
                </h3>
                <p className="text-xs text-[#5c7262]">
                  {posts[0]?.title ??
                    "Explore verified cleanups, shared errands, and group transit."}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab("community")}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-xl border border-[#14532d] px-3.5 py-2 text-xs font-semibold text-[#14532d] hover:bg-[#eef7ef]"
                >
                  <Users className="h-3.5 w-3.5" />
                  View Community Map
                </button>
              </div>

              <div className="rounded-2xl border border-[#dce7dc] bg-[#14532d] p-5 text-white shadow-xs space-y-2">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                  <Bot className="h-4 w-4" />
                  Ask Breathe AI
                </h3>
                <p className="text-xs text-emerald-100">
                  Get data-grounded health precautions, commute guidance, and
                  community matches.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab("breathe-ai")}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#14532d] hover:bg-emerald-50"
                >
                  Launch Assistant
                </button>
              </div>
            </section>
          </div>
        )}

        {/* ENVIRONMENTAL INTELLIGENCE MAP */}
        {activeTab === "env-map" && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMapLayer("aqi")}
                  aria-pressed={mapLayer === "aqi"}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
                    mapLayer === "aqi"
                      ? "bg-[#14532d] text-white"
                      : "border border-[#dce7dc] bg-white text-[#35523e]"
                  }`}
                >
                  Air Quality Layer
                </button>
                <button
                  type="button"
                  onClick={() => setMapLayer("fog")}
                  aria-pressed={mapLayer === "fog"}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
                    mapLayer === "fog"
                      ? "bg-[#14532d] text-white"
                      : "border border-[#dce7dc] bg-white text-[#35523e]"
                  }`}
                >
                  Fog &amp; Visibility Layer
                </button>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#35523e]">
                <input
                  type="checkbox"
                  checked={showReportsOnMap}
                  onChange={(e) => setShowReportsOnMap(e.target.checked)}
                  className="accent-[#14532d]"
                />
                Show Community Observations ({reports.length})
              </label>
            </div>

            <LeafletMap
              center={coordinates}
              mode="environment"
              layer={mapLayer}
              stations={envData?.stations ?? []}
              reports={reports}
              showReports={showReportsOnMap}
              routes={routeResult?.routes ?? []}
              recommendedRouteId={routeResult?.recommendedRouteId ?? null}
            />

            {/* Map Legend */}
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#dce7dc] bg-white px-4 py-2.5 text-[11px] text-[#4b6352]">
              <span className="font-semibold text-[#122117]">Legend:</span>
              {mapLayer === "aqi" ? (
                <>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#16a34a]" /> Good (≤50)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#ca8a04]" /> Moderate (51–100)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#ea580c]" /> Sensitive (101–150)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#dc2626]" /> Unhealthy (151+)
                  </span>
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#0284c7]" /> Low Fog Risk (≥2km)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#d97706]" /> Moderate Fog (&lt;2km)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#dc2626]" /> High Fog Hazard (&lt;500m)
                  </span>
                </>
              )}
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#f59e0b]" /> Community Observation
              </span>
            </div>

            {/* Smart Route Comparison */}
            <section className="rounded-2xl border border-[#dce7dc] bg-white p-5 shadow-xs space-y-4">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[#122117]">
                  <Route className="h-4 w-4 text-[#14532d]" />
                  Smart Route Comparison (Safety-First)
                </h2>
                <p className="text-xs text-[#5c7262]">
                  Compares up to 3 OSRM routes. Serious visibility hazards always
                  override minor AQI differences.
                </p>
              </div>

              <form
                onSubmit={handleCompareRoutes}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
              >
                <input
                  type="text"
                  required
                  aria-label="Starting location"
                  value={routeOrigin}
                  onChange={(e) => setRouteOrigin(e.target.value)}
                  placeholder="Start location"
                  className="rounded-xl border border-[#dce7dc] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  required
                  aria-label="Destination"
                  value={routeDest}
                  onChange={(e) => setRouteDest(e.target.value)}
                  placeholder="Destination"
                  className="rounded-xl border border-[#dce7dc] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={routeLoading}
                  className="rounded-xl bg-[#14532d] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
                >
                  {routeLoading ? "Comparing..." : "Compare Routes"}
                </button>
              </form>

              {routeError && (
                <div role="alert" className="text-xs text-red-700">
                  {routeError}
                </div>
              )}

              {routeResult && (
                <div className="space-y-3">
                  <p className="text-xs text-[#4b6352]">
                    {routeResult.dataNotice}
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {routeResult.routes.map((r) => {
                      const isRec = r.id === routeResult.recommendedRouteId;
                      return (
                        <div
                          key={r.id}
                          className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
                            r.visibilityHazard
                              ? "border-red-300 bg-red-50"
                              : isRec
                                ? "border-[#16a34a] bg-[#eef7ef]"
                                : "border-[#dce7dc] bg-[#f9fbf9]"
                          }`}
                        >
                          <div className="flex items-center justify-between font-semibold">
                            <span>{r.preference}</span>
                            {isRec && !r.visibilityHazard && (
                              <span className="rounded-full bg-[#14532d] px-2 py-0.5 text-[10px] text-white">
                                Recommended
                              </span>
                            )}
                          </div>
                          <p>
                            {r.distanceKm} km · {r.durationMinutes} min
                          </p>
                          <p>Est. Midpoint AQI: {r.estimatedAqi ?? "N/A"}</p>
                          <p>
                            Visibility:{" "}
                            {r.visibilityMeters !== null
                              ? `${r.visibilityMeters} m`
                              : "N/A"}
                          </p>
                          {r.safetyWarning && (
                            <p className="flex items-start gap-1 text-red-700 font-medium">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                              <span>{r.safetyWarning}</span>
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* Community Environmental Observation Form + Feed */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <form
                onSubmit={handleReportSubmit}
                className="rounded-2xl border border-[#dce7dc] bg-white p-5 shadow-xs space-y-3"
              >
                <h3 className="text-sm font-semibold text-[#122117]">
                  Report Community Environmental Observation
                </h3>
                <p className="text-[11px] text-[#5c7262]">
                  Logged as a temporary Community Observation (never overwrites
                  official/model AQI).
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="Observation type"
                    value={reportType}
                    onChange={(e) => setReportType(e.target.value)}
                    className="rounded-xl border border-[#dce7dc] px-3 py-2 text-xs bg-white"
                  >
                    <option value="smoke">Visible Smoke</option>
                    <option value="dust">Dust</option>
                    <option value="open_burning">Open Burning</option>
                    <option value="unusual_pollution">Unusual Pollution</option>
                    <option value="poor_visibility">Poor Road Visibility</option>
                  </select>
                  <select
                    aria-label="Severity"
                    value={reportSeverity}
                    onChange={(e) => setReportSeverity(e.target.value)}
                    className="rounded-xl border border-[#dce7dc] px-3 py-2 text-xs bg-white"
                  >
                    <option value="low">Low</option>
                    <option value="moderate">Moderate</option>
                    <option value="high">High</option>
                  </select>
                </div>
                <textarea
                  required
                  rows={2}
                  placeholder="Describe what you observe (no private addresses)..."
                  value={reportDesc}
                  onChange={(e) => setReportDesc(e.target.value)}
                  className="w-full rounded-xl border border-[#dce7dc] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[#14532d] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
                >
                  Submit Observation
                </button>
                {reportMsg && (
                  <p className="text-xs text-[#14532d] font-medium">
                    {reportMsg}
                  </p>
                )}
              </form>

              <div className="rounded-2xl border border-[#dce7dc] bg-white p-5 shadow-xs space-y-2.5">
                <h3 className="text-sm font-semibold text-[#122117]">
                  Active Community Observations
                </h3>
                {reports.length === 0 ? (
                  <p className="text-xs text-[#5c7262]">
                    No active observations reported.
                  </p>
                ) : (
                  reports.slice(0, 5).map((rep) => (
                    <div
                      key={rep.id}
                      className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-xs flex justify-between gap-2"
                    >
                      <div>
                        <span className="font-semibold capitalize text-amber-900">
                          {rep.report_type.replace("_", " ")} ({rep.severity})
                        </span>
                        <p className="text-[#1e3124] mt-0.5">
                          {rep.description}
                        </p>
                        <p className="text-[10px] text-[#5c7262] mt-1">
                          Community Observation · {rep.area_name}
                        </p>
                      </div>
                      <div className="flex items-start gap-1">
                        <button
                          type="button"
                          onClick={() => handleFlagReport(rep.id)}
                          aria-label="Flag report"
                          className="rounded-lg p-1.5 text-amber-800 hover:bg-amber-100"
                        >
                          <Flag className="h-3.5 w-3.5" />
                        </button>
                        {(rep.is_owner || rep.can_moderate) && (
                          <button
                            type="button"
                            onClick={() => handleDeleteReport(rep.id)}
                            aria-label="Delete report"
                            className="rounded-lg p-1.5 text-red-700 hover:bg-red-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        )}

        {/* COMMUNITY MAP & NETWORK */}
        {activeTab === "community" && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: "all", label: "All" },
                { id: "environmental_activity", label: "Environmental Activities" },
                { id: "request_offer", label: "Requests & Offers" },
                { id: "community_event", label: "Community Events" },
                { id: "shared_travel", label: "Shared Travel (18+ Verified)" },
              ].map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCategoryFilter(cat.id);
                    void loadCommunity(
                      cat.id,
                      coordinates.lat,
                      coordinates.lng
                    );
                  }}
                  aria-pressed={categoryFilter === cat.id}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                    categoryFilter === cat.id
                      ? "bg-[#14532d] text-white"
                      : "border border-[#dce7dc] bg-white text-[#35523e]"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <LeafletMap
              center={coordinates}
              mode="community"
              communityPosts={posts}
            />

            {/* Smart Matching & Meetup Suggestions */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-[#dce7dc] bg-white p-5 shadow-xs space-y-2.5">
                <h2 className="text-sm font-semibold text-[#14532d]">
                  AI-Assisted Community Matches
                </h2>
                {matches.length === 0 ? (
                  <p className="text-xs text-[#5c7262]">
                    No overlapping coordination matches found yet.
                  </p>
                ) : (
                  matches.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-xl bg-[#f4f8f4] p-3 text-xs space-y-1"
                    >
                      <p className="font-semibold text-[#122117]">{m.title}</p>
                      <p className="text-[#4b6352]">{m.explanation}</p>
                      <p className="text-[10px] text-[#5c7262]">{m.areaName}</p>
                    </div>
                  ))
                )}
              </div>

              {meetupSuggestion && (
                <div className="rounded-2xl border border-[#dce7dc] bg-white p-5 shadow-xs space-y-2 text-xs">
                  <h2 className="text-sm font-semibold text-[#14532d]">
                    Smart Public Meetup Suggestion
                  </h2>
                  <p className="font-semibold text-[#122117]">
                    {meetupSuggestion.venueType}
                  </p>
                  <p className="text-[#4b6352]">{meetupSuggestion.rationale}</p>
                  <p className="rounded-lg bg-[#eef7ef] p-2 text-[#14532d]">
                    {meetupSuggestion.airQualityConsideration}
                  </p>
                  <ul className="list-disc pl-4 text-[11px] text-[#5c7262] space-y-0.5">
                    {meetupSuggestion.safetyChecklist.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {/* Create Post + Feed */}
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <form
                onSubmit={handleCreatePost}
                className="rounded-2xl border border-[#dce7dc] bg-white p-5 shadow-xs space-y-3"
              >
                <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                  <Plus className="h-4 w-4 text-[#14532d]" />
                  Create Community Post
                </h3>
                <select
                  aria-label="Post category"
                  value={postCategory}
                  onChange={(e) => setPostCategory(e.target.value)}
                  className="w-full rounded-xl border border-[#dce7dc] px-3 py-2 text-xs bg-white"
                >
                  <option value="environmental_activity">
                    Environmental Activity
                  </option>
                  <option value="request_offer">Requests &amp; Offers</option>
                  <option value="community_event">Community Event</option>
                  <option value="shared_travel">
                    Shared Travel (Verified 18+ Only)
                  </option>
                </select>
                {postCategory === "shared_travel" && (
                  <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 p-2 text-[11px] text-amber-800">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    Safety policy: Shared travel is restricted to verified
                    adult (18+) accounts.
                  </p>
                )}
                <input
                  type="text"
                  required
                  placeholder="Title"
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  className="w-full rounded-xl border border-[#dce7dc] px-3 py-2 text-xs"
                />
                <textarea
                  required
                  rows={3}
                  placeholder="Description (approximate area only — no home addresses)"
                  value={postDesc}
                  onChange={(e) => setPostDesc(e.target.value)}
                  className="w-full rounded-xl border border-[#dce7dc] px-3 py-2 text-xs"
                />
                <select
                  aria-label="Post expiry"
                  value={postExpiryHours}
                  onChange={(e) => setPostExpiryHours(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#dce7dc] px-3 py-2 text-xs bg-white"
                >
                  <option value={6}>Expires in 6 hours</option>
                  <option value={24}>Expires in 24 hours</option>
                  <option value={72}>Expires in 3 days</option>
                </select>
                <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#dce7dc] bg-[#f7faf7] px-3 py-2 text-xs font-medium text-[#14532d] hover:bg-[#eaf3ea]">
                  <Camera className="h-3.5 w-3.5" />
                  <span>
                    {postImageDataUrl ? "Photo Attached ✓" : "Optional Photo (≤300KB)"}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handlePostImageUpload}
                    className="sr-only"
                  />
                </label>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#14532d] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
                >
                  Publish Post
                </button>
                {postError && (
                  <p role="alert" className="text-xs text-red-700">
                    {postError}
                  </p>
                )}
                {postSuccess && (
                  <p className="text-xs text-[#14532d]">{postSuccess}</p>
                )}
              </form>

              <div className="lg:col-span-2 space-y-3">
                {posts.map((post) => (
                  <article
                    key={post.id}
                    className="rounded-2xl border border-[#dce7dc] bg-white p-4 shadow-xs space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-[#eef7ef] px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[#14532d]">
                          {post.category.replace("_", " ")}
                        </span>
                        {post.status === "completed" && (
                          <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                            Completed
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-[#5c7262]">
                        {post.area_name}
                      </span>
                    </div>

                    {editingPostId === post.id ? (
                      <div className="space-y-2 pt-1">
                        <input
                          type="text"
                          aria-label="Edit post title"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="w-full rounded-lg border border-[#dce7dc] px-2.5 py-1.5 text-xs"
                        />
                        <textarea
                          rows={2}
                          aria-label="Edit post description"
                          value={editDesc}
                          onChange={(e) => setEditDesc(e.target.value)}
                          className="w-full rounded-lg border border-[#dce7dc] px-2.5 py-1.5 text-xs"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleSavePostEdit(post.id)}
                            className="rounded-lg bg-[#14532d] px-3 py-1 text-xs font-semibold text-white"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingPostId(null)}
                            className="rounded-lg border border-[#dce7dc] px-3 py-1 text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <h4 className="text-sm font-semibold text-[#122117]">
                          {post.title}
                        </h4>
                        <p className="text-xs text-[#4b6352]">
                          {post.description}
                        </p>
                      </>
                    )}

                    {post.image_data_url && (
                      <Image
                        src={post.image_data_url}
                        alt={`Community post image for ${post.title}`}
                        width={640}
                        height={320}
                        unoptimized
                        className="max-h-48 w-full rounded-xl object-cover border border-[#dce7dc]"
                      />
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                      <span className="text-[11px] text-[#5c7262]">
                        By {post.author_name}
                        {post.author_verified ? " · Verified" : ""}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleInterest(post.id)}
                          className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                            post.user_interested
                              ? "bg-[#14532d] text-white"
                              : "border border-[#14532d] text-[#14532d]"
                          }`}
                        >
                          {post.user_interested
                            ? "Interested ✓"
                            : "Express Interest"}{" "}
                          ({post.interest_count})
                        </button>
                        {post.is_owner && post.status === "active" && (
                          <button
                            type="button"
                            onClick={() => handleCompleteAndLogImpact(post)}
                            title="Mark completed and log to Impact Tracker"
                            className="inline-flex items-center gap-1 rounded-lg bg-[#eef7ef] px-2.5 py-1 text-xs font-semibold text-[#14532d] hover:bg-[#dcf0de]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Log Impact</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleFlagPost(post.id)}
                          aria-label="Report post"
                          className="rounded-lg p-1.5 text-[#5c7262] hover:bg-[#f4f8f4]"
                        >
                          <Flag className="h-3.5 w-3.5" />
                        </button>
                        {(post.is_owner || post.can_moderate) && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPostId(post.id);
                                setEditTitle(post.title);
                                setEditDesc(post.description);
                              }}
                              aria-label="Edit post"
                              className="rounded-lg p-1.5 text-[#14532d] hover:bg-[#eef7ef]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePost(post.id)}
                              aria-label="Delete post"
                              className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* BREATHE AI */}
        {activeTab === "breathe-ai" && (
          <BreatheAiPanel
            coordinates={coordinates}
            locationName={locationName}
            isAuthenticated={Boolean(user)}
            onRequireAuth={() => setAuthModalOpen(true)}
            onReportSubmitted={() => void loadReports()}
          />
        )}

        {/* IMPACT TRACKER */}
        {activeTab === "impact" && (
          <ImpactDashboard
            isAuthenticated={Boolean(user)}
            onRequireAuth={() => setAuthModalOpen(true)}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-30 flex md:hidden border-t border-[#dce7dc] bg-white/95 backdrop-blur-sm"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-pressed={active}
              className={`flex flex-1 flex-col items-center justify-center py-2 text-[10px] font-semibold ${
                active ? "text-[#14532d]" : "text-[#5c7262]"
              }`}
            >
              <Icon className="h-4 w-4 mb-0.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={(u) => {
          setUser(u);
          void loadReports();
          void loadCommunity(categoryFilter, coordinates.lat, coordinates.lng);
        }}
      />
    </div>
  );
}
