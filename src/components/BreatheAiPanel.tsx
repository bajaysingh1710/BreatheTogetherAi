"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Bot,
  Camera,
  CheckCircle2,
  Send,
  Sparkles,
} from "lucide-react";
import type { Coordinates } from "@/types";

interface BreatheAiResponse {
  mode: "gemini-live" | "grounded-retrieval-demo";
  answer: string;
  healthPrecautions: string[];
  routeAdvice: string | null;
  communityOpportunities: Array<{
    id: string;
    title: string;
    category: string;
    areaName: string;
  }>;
  imageObservation: {
    visualSummary: string;
    detectedSigns: string[];
    suggestedReportType:
      | "smoke"
      | "dust"
      | "open_burning"
      | "unusual_pollution"
      | "poor_visibility";
    accuracyDisclaimer: string;
  } | null;
  proactiveAlerts: string[];
  citations: string[];
}

interface BreatheAiPanelProps {
  coordinates: Coordinates;
  locationName: string;
  isAuthenticated: boolean;
  onRequireAuth: () => void;
  onReportSubmitted: () => void;
}

const QUICK_PROMPTS = [
  "Is the air suitable for outdoor exercise today?",
  "Should I take my car to college today or use transit?",
  "Are there any community activities or shared errands nearby?",
  "What precautions should families take during winter smog?",
];

export function BreatheAiPanel({
  coordinates,
  locationName,
  isAuthenticated,
  onRequireAuth,
  onReportSubmitted,
}: BreatheAiPanelProps) {
  const [message, setMessage] = useState("");
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<
    "image/png" | "image/jpeg" | "image/webp" | null
  >(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<BreatheAiResponse | null>(null);
  const [history, setHistory] = useState<
    Array<{ question: string; mode: string; answer: string }>
  >([]);
  const [cacheHeader, setCacheHeader] = useState<string | null>(null);
  const [reportMsg, setReportMsg] = useState<string | null>(null);

  function handleImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError("Please upload a PNG, JPEG, or WebP image.");
      return;
    }
    if (file.size > 1_000_000) {
      setError("Image must be under 1 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const base64 = result.split(",")[1] ?? "";
      setImageBase64(base64);
      setImageMimeType(
        file.type as "image/png" | "image/jpeg" | "image/webp"
      );
      setError(null);
    };
    reader.readAsDataURL(file);
  }

  async function askBreatheAi(customPrompt?: string) {
    const q = (customPrompt ?? message).trim();
    if (q.length < 2) return;
    setLoading(true);
    setError(null);
    setReportMsg(null);

    try {
      const res = await fetch("/api/breathe-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: q,
          lat: coordinates.lat,
          lng: coordinates.lng,
          locationName,
          origin: origin.trim() || undefined,
          destination: destination.trim() || undefined,
          imageBase64: imageBase64 ?? undefined,
          imageMimeType: imageMimeType ?? undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to reach Breathe AI");
      setResponse(data);
      setHistory((prev) => [
        { question: q, mode: data.mode, answer: data.answer },
        ...prev.slice(0, 4),
      ]);
      setCacheHeader(res.headers.get("X-Cache"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Breathe AI error");
    } finally {
      setLoading(false);
    }
  }

  async function submitObservationFromImage() {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    if (!response?.imageObservation) return;
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reportType: response.imageObservation.suggestedReportType,
          severity: "moderate",
          description: response.imageObservation.visualSummary.slice(0, 350),
          lat: coordinates.lat,
          lng: coordinates.lng,
          areaName: locationName,
          expiryHours: 6,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to submit report");
      setReportMsg("Submitted as a Community Observation on the Environmental Map.");
      onReportSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit report");
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[#dce7dc] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#14532d] text-white">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#122117]">
                Breathe AI — Grounded Environmental Advisor
              </h2>
              <p className="text-xs text-[#5c7262]">
                Retrieves live Open-Meteo AQI/weather, OSRM routes &amp; community posts for{" "}
                <strong>{locationName}</strong>
              </p>
            </div>
          </div>
          {response && (
            <div className="flex items-center gap-2 text-xs">
              <span className="rounded-full bg-[#eef7ef] px-2.5 py-1 font-medium text-[#14532d]">
                {response.mode === "gemini-live"
                  ? "Gemini Live"
                  : "Grounded Retrieval Demo"}
              </span>
              {cacheHeader === "HIT" && (
                <span className="rounded-full bg-amber-100 px-2.5 py-1 font-medium text-amber-800">
                  Cached
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2 mb-4">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => {
                setMessage(q);
                void askBreatheAi(q);
              }}
              className="rounded-full border border-[#dce7dc] bg-[#f7faf7] px-3 py-1.5 text-xs font-medium text-[#14532d] hover:bg-[#eaf3ea]"
            >
              {q}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void askBreatheAi();
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              aria-label="Optional travel origin"
              placeholder="Optional origin (e.g., Connaught Place, Delhi)"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              className="rounded-xl border border-[#dce7dc] px-3 py-2 text-xs focus:border-[#14532d] focus:outline-none"
            />
            <input
              type="text"
              aria-label="Optional travel destination"
              placeholder="Optional destination (e.g., India Gate, Delhi)"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              className="rounded-xl border border-[#dce7dc] px-3 py-2 text-xs focus:border-[#14532d] focus:outline-none"
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              required
              aria-label="Ask Breathe AI"
              placeholder="Ask about local air quality, visibility, commute choices, or community activities..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="flex-1 rounded-xl border border-[#dce7dc] px-3.5 py-2.5 text-sm focus:border-[#14532d] focus:outline-none"
            />
            <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#dce7dc] bg-[#f7faf7] px-3 py-2 text-xs font-medium text-[#14532d] hover:bg-[#eaf3ea]">
              <Camera className="h-4 w-4" />
              <span>{imageBase64 ? "Photo Ready" : "Photo"}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleImageChange}
                className="sr-only"
              />
            </label>
            {imageBase64 && (
              <button
                type="button"
                onClick={() => {
                  setImageBase64(null);
                  setImageMimeType(null);
                }}
                className="rounded-xl border border-[#dce7dc] px-2.5 py-2 text-xs text-[#5c7262] hover:bg-[#f4f8f4]"
              >
                Clear Photo
              </button>
            )}
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#14532d] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span>{loading ? "Analyzing..." : "Ask"}</span>
            </button>
          </div>
        </form>

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            {error}
          </div>
        )}
      </div>

      {response && (
        <div
          aria-live="polite"
          aria-atomic="true"
          className="space-y-4 rounded-2xl border border-[#dce7dc] bg-white p-5 shadow-xs"
        >
          {response.proactiveAlerts.length > 0 && (
            <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50 p-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                <AlertTriangle className="h-4 w-4" />
                Proactive Environmental Alerts
              </p>
              <ul className="list-disc pl-5 text-xs text-amber-800 space-y-1">
                {response.proactiveAlerts.map((alert, idx) => (
                  <li key={idx}>{alert}</li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#14532d] mb-1.5">
              <Sparkles className="h-4 w-4" />
              Grounded Guidance
            </h3>
            <p className="text-sm leading-relaxed text-[#1e3124]">
              {response.answer}
            </p>
          </div>

          {response.healthPrecautions.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-[#4b6352] mb-1.5">
                Recommended Precautions
              </h4>
              <ul className="space-y-1 text-xs text-[#1e3124]">
                {response.healthPrecautions.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#16a34a] mt-0.5 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {response.routeAdvice && (
            <div className="rounded-xl bg-[#f4f8f4] p-3 text-xs text-[#1e3124]">
              <strong className="text-[#14532d]">Route &amp; Commute Context:</strong>{" "}
              {response.routeAdvice}
            </div>
          )}

          {response.communityOpportunities.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-[#4b6352] mb-1.5">
                Matching Community Opportunities
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {response.communityOpportunities.map((op) => (
                  <div
                    key={op.id}
                    className="rounded-xl border border-[#dce7dc] bg-[#f9fbf9] p-2.5 text-xs"
                  >
                    <p className="font-semibold text-[#122117]">{op.title}</p>
                    <p className="text-[#5c7262]">
                      {op.category.replace("_", " ")} · {op.areaName}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {response.imageObservation && (
            <div className="rounded-xl border border-[#dce7dc] bg-[#f7faf7] p-3.5 space-y-2 text-xs">
              <p className="font-semibold text-[#14532d]">
                Image Observation Analysis
              </p>
              <p>{response.imageObservation.visualSummary}</p>
              <p className="text-amber-800 font-medium">
                {response.imageObservation.accuracyDisclaimer}
              </p>
              <button
                type="button"
                onClick={submitObservationFromImage}
                className="rounded-lg bg-[#14532d] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
              >
                Submit as Community Observation
              </button>
              {reportMsg && (
                <p className="text-emerald-700 font-medium">{reportMsg}</p>
              )}
            </div>
          )}

          <div className="border-t border-[#e8f0e8] pt-3">
            <p className="text-[11px] font-semibold text-[#4b6352] mb-1">
              Data Sources &amp; Verification
            </p>
            <ul className="space-y-0.5 text-[11px] text-[#5c7262]">
              {response.citations.map((c, idx) => (
                <li key={idx}>• {c}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {history.length > 1 && (
        <section className="rounded-2xl border border-[#dce7dc] bg-white p-4 shadow-xs space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[#4b6352]">
            Recent Session Questions
          </h3>
          {history.slice(1).map((item, idx) => (
            <div
              key={idx}
              className="rounded-xl bg-[#f7faf7] p-3 text-xs space-y-1"
            >
              <p className="font-semibold text-[#14532d]">{item.question}</p>
              <p className="text-[#4b6352] line-clamp-2">{item.answer}</p>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
