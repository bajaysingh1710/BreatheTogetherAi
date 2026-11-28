# BreatheTogether AI

A full-stack GenAI-powered environmental intelligence and community coordination platform built with **Next.js 16 (App Router, TypeScript strict)**, **Tailwind CSS**, **Leaflet + OpenStreetMap**, **Open-Meteo**, **OSRM**, **Node.js SQLite (`node:sqlite`)**, and **Google Gemini (`@google/genai`)**.

---

## Core Features

1. **Environmental Intelligence Map**
   - Live **Open-Meteo Air Quality** (`us_aqi`, `pm2_5`, `pm10`, `no2`, `ozone`) & **Weather / Visibility** (`visibility`, `weather_code`, `wind_speed_10m`, `humidity`) across a 5-point regional grid.
   - **Fog & Visibility** is strictly separated from **Air Quality** with independent layer switching.
   - **Community Environmental Observations** (smoke, dust, open burning, unusual pollution, poor road visibility) with expiry, moderation/flagging, and clear `Community Observation` labelling.
   - **Safety-First Smart Route Comparison** (up to 3 OSRM routes): prioritizes road visibility safety over minor AQI improvements.

2. **Community Map and Network**
   - 4 categories: Environmental Activities, Requests & Offers, Community Events, and Shared Travel.
   - Approximate ~1 km public map coordinates (`roundApproxCoordinate`), post expiry, interest toggling, flagging/moderation, and owner deletion.
   - **Safety Policy**: Shared travel is restricted to verified adult (`18+`) accounts.
   - **AI-Assisted Matching & Safe Meetup Suggestions**: Identifies shared shopping/cleanup synergies and suggests accessible public venues based on live AQI/fog.

3. **Breathe AI — Grounded Intelligent Assistant**
   - Backend retrieval from live Open-Meteo AQI/weather, OSRM routes, and SQLite community posts.
   - Supports environmental photo uploads with explicit uncertainty & AQI-limitation disclaimers.
   - Operates in **Gemini Live** mode when `GEMINI_API_KEY` is configured, or **Grounded Retrieval Demo** mode without fabricating any numbers.

4. **Environmental Impact Tracker**
   - Individual & Community dashboards linked to completed activities and shared journeys.
   - Transparent calculation formulas with conservative car-replacement factors (`0.65` for shared travel, `0.55` for coordinated shopping).

---

## Quick Start (Local Development)

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment (optional for Breathe AI LLM)**:
   ```bash
   cp .env.example .env.local
   ```
   Add `GEMINI_API_KEY=...` in `.env.local` to enable Gemini Live & Image Understanding. Without it, Breathe AI runs in **Grounded Retrieval Demo** mode using real Open-Meteo & SQLite data.

3. **Run the development server**:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`. Use **Sign In → Quick Sign-In: Verified Demo Adult Account** (or register your own account) to post, flag, or log impact.

4. **Run tests & production build**:
   ```bash
   npm test
   npm run build
   ```

---

## Database Schema & Migrations

- SQLite database auto-initializes at `data/breathe-together.db` using [db/migrations/001_init.sql](db/migrations/001_init.sql).
- Schema is PostgreSQL-compatible (documented in `001_init.sql` for PostGIS migration).

## API Endpoints

- `GET /api/health` — Service & integration status
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/environment?lat=...&lng=...` or `?q=City` — Live Open-Meteo AQI & Fog/Visibility
- `POST /api/routes` — OSRM + Open-Meteo safety-first route comparison
- `GET / POST / PATCH /api/reports` — Community environmental observations
- `GET / POST /api/community`, `PATCH / DELETE /api/community/[id]`, `GET /api/community/match`
- `POST /api/breathe-ai` — Grounded AI guidance & image analysis (with SHA-256 cache)
- `GET / POST /api/impact` — Individual & collective impact metrics
