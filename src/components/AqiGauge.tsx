"use client";

import React from "react";

interface AqiGaugeProps {
  aqi: number | null;
  category: string;
  pm25: number | null;
  pm10: number | null;
}

function getAqiColor(aqi: number | null): string {
  if (aqi === null) return "#64748b";
  if (aqi <= 50) return "#16a34a";
  if (aqi <= 100) return "#ca8a04";
  if (aqi <= 150) return "#ea580c";
  if (aqi <= 200) return "#dc2626";
  if (aqi <= 300) return "#9333ea";
  return "#7f1d1d";
}

export function AqiGauge({ aqi, category, pm25, pm10 }: AqiGaugeProps) {
  const clamped = aqi === null ? 0 : Math.min(350, Math.max(0, aqi));
  const pct = clamped / 350;
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct * 0.75);
  const strokeColor = getAqiColor(aqi);

  return (
    <div className="flex items-center gap-5">
      <div
        role="img"
        aria-label={
          aqi !== null
            ? `Air Quality Index ${aqi}, ${category}`
            : "Air Quality Index unavailable"
        }
        className="relative h-36 w-36 shrink-0 flex items-center justify-center"
      >
        <svg
          viewBox="0 0 140 140"
          className="h-full w-full -rotate-[225deg]"
          aria-hidden="true"
        >
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke="#e4ede4"
            strokeWidth="12"
            strokeDasharray={`${circumference * 0.75} ${circumference}`}
            strokeLinecap="round"
          />
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth="12"
            strokeDasharray={`${circumference * 0.75} ${circumference}`}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            className="transition-all duration-500"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-3xl font-bold tracking-tight text-[#122117]">
            {aqi ?? "—"}
          </span>
          <span className="text-[11px] font-medium uppercase tracking-wider text-[#4b6352]">
            US AQI
          </span>
        </div>
      </div>

      <div className="space-y-2 min-w-0">
        <div>
          <span
            className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold text-white"
            style={{ backgroundColor: strokeColor }}
          >
            {category}
          </span>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
          <div>
            <dt className="text-[#5c7262]">PM2.5</dt>
            <dd className="font-semibold text-[#122117]">
              {pm25 !== null ? `${pm25} µg/m³` : "N/A"}
            </dd>
          </div>
          <div>
            <dt className="text-[#5c7262]">PM10</dt>
            <dd className="font-semibold text-[#122117]">
              {pm10 !== null ? `${pm10} µg/m³` : "N/A"}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
