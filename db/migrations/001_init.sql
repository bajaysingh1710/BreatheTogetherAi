-- BreatheTogether AI — Initial Relational Schema (SQLite / PostgreSQL compatible)
-- Note: For PostgreSQL + PostGIS production deployments, replace TEXT timestamps
-- with TIMESTAMPTZ and lat/lng pairs with GEOGRAPHY(Point, 4326).

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'moderator')),
  age_group TEXT NOT NULL DEFAULT 'adult_18_plus' CHECK (age_group IN ('adult_18_plus', 'minor_restricted')),
  verified INTEGER NOT NULL DEFAULT 0,
  community_code TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS community_reports (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL,
  report_type TEXT NOT NULL CHECK (report_type IN ('smoke', 'dust', 'open_burning', 'unusual_pollution', 'poor_visibility')),
  severity TEXT NOT NULL CHECK (severity IN ('low', 'moderate', 'high')),
  description TEXT NOT NULL,
  approx_lat REAL NOT NULL,
  approx_lng REAL NOT NULL,
  area_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'flagged', 'removed')),
  flag_count INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS community_posts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL,
  author_verified INTEGER NOT NULL DEFAULT 0,
  category TEXT NOT NULL CHECK (category IN ('environmental_activity', 'request_offer', 'community_event', 'shared_travel')),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  approx_lat REAL NOT NULL,
  approx_lng REAL NOT NULL,
  area_name TEXT NOT NULL,
  image_data_url TEXT,
  scheduled_at TEXT,
  expires_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'flagged', 'removed')),
  flag_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS community_interests (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_name TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(post_id, user_id)
);

CREATE TABLE IF NOT EXISTS content_flags (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL CHECK (target_type IN ('post', 'report')),
  target_id TEXT NOT NULL,
  reporter_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(target_type, target_id, reporter_user_id)
);

CREATE TABLE IF NOT EXISTS impact_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id TEXT REFERENCES community_posts(id) ON DELETE SET NULL,
  activity_type TEXT NOT NULL CHECK (activity_type IN ('cleanup_drive', 'tree_planting', 'coordinated_shopping', 'shared_travel', 'awareness_event')),
  title TEXT NOT NULL,
  participants_count INTEGER NOT NULL DEFAULT 1,
  distance_km REAL NOT NULL DEFAULT 0,
  co2_avoided_kg REAL NOT NULL DEFAULT 0,
  fuel_saved_liters REAL NOT NULL DEFAULT 0,
  trips_avoided REAL NOT NULL DEFAULT 0,
  formula_summary TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_cache (
  cache_key TEXT PRIMARY KEY,
  response_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
