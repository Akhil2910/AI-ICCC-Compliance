CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','contractor','piu','pdmc','viewer')),
  ulb TEXT,
  password_hash TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

-- Smart poles and cameras.
CREATE TABLE IF NOT EXISTS points (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('pole','camera')),
  ulb TEXT NOT NULL,
  place TEXT NOT NULL,
  area TEXT NOT NULL DEFAULT '',
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  site_approved BOOLEAN NOT NULL DEFAULT FALSE,
  origin TEXT,
  camera_type TEXT,
  purposes JSONB NOT NULL DEFAULT '[]',
  certificate TEXT NOT NULL DEFAULT '',
  units JSONB NOT NULL DEFAULT '[]',
  comment TEXT NOT NULL DEFAULT '',
  is_sample BOOLEAN NOT NULL DEFAULT FALSE,
  created_by INTEGER REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS points_ulb ON points (ulb);

CREATE TABLE IF NOT EXISTS network_links (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  ulb TEXT NOT NULL,
  owner TEXT NOT NULL DEFAULT '',
  coordinates JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS software (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('application','ai','centre')),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  coverage TEXT NOT NULL DEFAULT '',
  improves TEXT NOT NULL DEFAULT '',
  comment TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS ai_measures (
  id SERIAL PRIMARY KEY,
  software_id INTEGER NOT NULL REFERENCES software(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  unit TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('up','down')),
  ulb TEXT,
  baseline DOUBLE PRECISION NOT NULL,
  baseline_period TEXT NOT NULL,
  baseline_comment TEXT NOT NULL DEFAULT '',
  is_sample BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE TABLE IF NOT EXISTS ai_values (
  measure_id INTEGER NOT NULL REFERENCES ai_measures(id) ON DELETE CASCADE,
  year INTEGER NOT NULL CHECK (year BETWEEN 1 AND 15),
  value DOUBLE PRECISION NOT NULL,
  comment TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (measure_id, year)
);

-- Every tick-box and every check answer. It passes two steps: PIU, then PDMC.
CREATE TABLE IF NOT EXISTS entries (
  id SERIAL PRIMARY KEY,
  item_type TEXT NOT NULL,
  item_id TEXT NOT NULL,
  key TEXT NOT NULL,
  ulb TEXT,
  value TEXT NOT NULL,
  comment TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('recorded','checked','approved','returned')),
  recorded_by INTEGER REFERENCES users(id),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  checked_by INTEGER REFERENCES users(id),
  checked_at TIMESTAMPTZ,
  approved_by INTEGER REFERENCES users(id),
  approved_at TIMESTAMPTZ,
  return_reason TEXT NOT NULL DEFAULT '',
  UNIQUE (item_type, item_id, key)
);
CREATE INDEX IF NOT EXISTS entries_status ON entries (status);

CREATE TABLE IF NOT EXISTS files (
  id SERIAL PRIMARY KEY,
  item_type TEXT NOT NULL,
  item_id TEXT NOT NULL,
  key TEXT NOT NULL DEFAULT '',
  stored_name TEXT NOT NULL,
  original_name TEXT NOT NULL,
  mime TEXT NOT NULL,
  uploaded_by INTEGER REFERENCES users(id),
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS files_item ON files (item_type, item_id);

CREATE TABLE IF NOT EXISTS reports (
  id SERIAL PRIMARY KEY,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  report_date DATE NOT NULL,
  comment TEXT NOT NULL DEFAULT '',
  created_by INTEGER REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS history (
  id SERIAL PRIMARY KEY,
  item_type TEXT NOT NULL,
  item_id TEXT NOT NULL,
  text TEXT NOT NULL,
  user_id INTEGER REFERENCES users(id),
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS history_item ON history (item_type, item_id);

-- Map layers that people upload. slot 'districts' or 'state' replaces the boundary file that comes with the app.
CREATE TABLE IF NOT EXISTS map_layers (
  id SERIAL PRIMARY KEY,
  slot TEXT UNIQUE CHECK (slot IN ('districts','state')),
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  show_names BOOLEAN NOT NULL DEFAULT TRUE,
  file_name TEXT NOT NULL,
  shapes INTEGER NOT NULL,
  data TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  uploaded_by INTEGER REFERENCES users(id),
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
