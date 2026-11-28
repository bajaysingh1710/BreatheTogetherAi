"use client";

import React, { useEffect } from "react";
import {
  Circle,
  CircleMarker,
  MapContainer,
  Polyline,
  Popup,
  TileLayer,
  useMap,
} from "react-leaflet";
import type {
  EvaluatedRoute,
  StationPoint,
} from "@/lib/environmental-client";
import type { Coordinates } from "@/types";

export interface MapReportItem {
  id: string;
  report_type: string;
  severity: string;
  description: string;
  approx_lat: number;
  approx_lng: number;
  area_name: string;
  created_at: string;
}

export interface MapCommunityPostItem {
  id: string;
  category: string;
  title: string;
  description: string;
  approx_lat: number;
  approx_lng: number;
  area_name: string;
  author_name: string;
  interest_count: number;
}

interface LeafletMapClientProps {
  center: Coordinates;
  mode: "environment" | "community";
  layer?: "aqi" | "fog";
  stations?: StationPoint[];
  reports?: MapReportItem[];
  showReports?: boolean;
  routes?: EvaluatedRoute[];
  recommendedRouteId?: string | null;
  communityPosts?: MapCommunityPostItem[];
}

function RecenterMap({ center }: { center: Coordinates }) {
  const map = useMap();
  useEffect(() => {
    map.setView([center.lat, center.lng], map.getZoom(), { animate: true });
  }, [center.lat, center.lng, map]);
  return null;
}

function aqiMarkerColor(aqi: number | null): string {
  if (aqi === null) return "#64748b";
  if (aqi <= 50) return "#16a34a";
  if (aqi <= 100) return "#ca8a04";
  if (aqi <= 150) return "#ea580c";
  if (aqi <= 200) return "#dc2626";
  return "#9333ea";
}

function fogMarkerColor(risk: string): string {
  if (risk === "High") return "#dc2626";
  if (risk === "Moderate") return "#d97706";
  if (risk === "Low") return "#0284c7";
  return "#64748b";
}

function categoryColor(category: string): string {
  switch (category) {
    case "environmental_activity":
      return "#15803d";
    case "request_offer":
      return "#0284c7";
    case "community_event":
      return "#7c3aed";
    case "shared_travel":
      return "#d97706";
    default:
      return "#14532d";
  }
}

export default function LeafletMapClient({
  center,
  mode,
  layer = "aqi",
  stations = [],
  reports = [],
  showReports = true,
  routes = [],
  recommendedRouteId = null,
  communityPosts = [],
}: LeafletMapClientProps) {
  return (
    <MapContainer
      center={[center.lat, center.lng]}
      zoom={12}
      className="h-[380px] w-full rounded-2xl border border-[#dce7dc]"
    >
      <RecenterMap center={center} />
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      {mode === "environment" &&
        stations.map((st) => {
          const color =
            layer === "aqi"
              ? aqiMarkerColor(st.aqi)
              : fogMarkerColor(st.fogRisk);
          return (
            <CircleMarker
              key={st.id}
              center={[st.coordinates.lat, st.coordinates.lng]}
              radius={14}
              pathOptions={{
                color,
                fillColor: color,
                fillOpacity: 0.45,
                weight: 2,
              }}
            >
              <Popup>
                <div className="text-xs space-y-1 min-w-[170px]">
                  <p className="font-semibold text-[#122117]">{st.label}</p>
                  {layer === "aqi" ? (
                    <>
                      <p>
                        AQI: <strong>{st.aqi ?? "N/A"}</strong> ({st.category})
                      </p>
                      <p>
                        PM2.5: {st.pm25 ?? "N/A"} µg/m³ · PM10:{" "}
                        {st.pm10 ?? "N/A"} µg/m³
                      </p>
                    </>
                  ) : (
                    <>
                      <p>
                        Fog Risk: <strong>{st.fogRisk}</strong>
                      </p>
                      <p>
                        Visibility:{" "}
                        {st.visibilityMeters !== null
                          ? `${st.visibilityMeters} m`
                          : "N/A"}
                      </p>
                    </>
                  )}
                  <p className="text-[10px] text-slate-500">
                    {st.measurementType} · {st.source}
                  </p>
                </div>
              </Popup>
            </CircleMarker>
          );
        })}

      {mode === "environment" &&
        showReports &&
        reports.map((rep) => (
          <CircleMarker
            key={rep.id}
            center={[rep.approx_lat, rep.approx_lng]}
            radius={9}
            pathOptions={{
              color: "#b45309",
              fillColor: "#f59e0b",
              fillOpacity: 0.85,
              weight: 2,
            }}
          >
            <Popup>
              <div className="text-xs space-y-1 max-w-[200px]">
                <span className="inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                  Community Observation
                </span>
                <p className="font-semibold capitalize">
                  {rep.report_type.replace("_", " ")} ({rep.severity})
                </p>
                <p>{rep.description}</p>
                <p className="text-[10px] text-slate-500">{rep.area_name}</p>
              </div>
            </Popup>
          </CircleMarker>
        ))}

      {mode === "environment" &&
        routes.map((route) => {
          const isRecommended = route.id === recommendedRouteId;
          const color = route.visibilityHazard
            ? "#dc2626"
            : isRecommended
              ? "#15803d"
              : "#0284c7";
          return (
            <Polyline
              key={route.id}
              positions={route.geometry.map((g) => [g.lat, g.lng])}
              pathOptions={{
                color,
                weight: isRecommended ? 6 : 4,
                opacity: isRecommended ? 0.95 : 0.65,
                dashArray: route.visibilityHazard ? "8 6" : undefined,
              }}
            >
              <Popup>
                <div className="text-xs space-y-1">
                  <p className="font-semibold">
                    {route.preference} Route{" "}
                    {isRecommended ? "(Recommended)" : ""}
                  </p>
                  <p>
                    {route.distanceKm} km · {route.durationMinutes} min
                  </p>
                  <p>Est. Midpoint AQI: {route.estimatedAqi ?? "N/A"}</p>
                  {route.safetyWarning && (
                    <p className="text-red-700 font-medium">
                      {route.safetyWarning}
                    </p>
                  )}
                </div>
              </Popup>
            </Polyline>
          );
        })}

      {mode === "community" &&
        communityPosts.map((post) => {
          const color = categoryColor(post.category);
          return (
            <React.Fragment key={post.id}>
              <Circle
                center={[post.approx_lat, post.approx_lng]}
                radius={700}
                pathOptions={{
                  color,
                  fillColor: color,
                  fillOpacity: 0.12,
                  weight: 1,
                }}
              />
              <CircleMarker
                center={[post.approx_lat, post.approx_lng]}
                radius={9}
                pathOptions={{
                  color: "#ffffff",
                  fillColor: color,
                  fillOpacity: 0.95,
                  weight: 2,
                }}
              >
                <Popup>
                  <div className="text-xs space-y-1 max-w-[210px]">
                    <p className="font-semibold text-[#122117]">{post.title}</p>
                    <p className="text-slate-600">{post.description}</p>
                    <p className="text-[10px] text-slate-500">
                      {post.area_name} · {post.interest_count} interested
                    </p>
                  </div>
                </Popup>
              </CircleMarker>
            </React.Fragment>
          );
        })}
    </MapContainer>
  );
}
