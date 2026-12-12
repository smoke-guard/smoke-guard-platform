-- A university is any customer site: school, restaurant, hospital or office.
CREATE TABLE IF NOT EXISTS universities (
  id SERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  code VARCHAR(20) UNIQUE NOT NULL,
  type VARCHAR(20) NOT NULL DEFAULT 'school' CHECK (type IN ('school', 'restaurant', 'hospital', 'office', 'other')),
  address VARCHAR(255) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS buildings (
  id SERIAL PRIMARY KEY,
  university_id INTEGER NOT NULL REFERENCES universities(id),
  name VARCHAR(100) NOT NULL,
  floors SMALLINT NOT NULL CHECK (floors BETWEEN 1 AND 200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (university_id, name)
);

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  university_id INTEGER REFERENCES universities(id),
  username VARCHAR(50) UNIQUE NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  full_name VARCHAR(100) NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'supervisor' CHECK (role IN ('admin', 'manager', 'supervisor')),
  -- Hours 0-23 in APP_TIMEZONE. NULL means the person gets alerts at any time.
  shift_start SMALLINT CHECK (shift_start BETWEEN 0 AND 23),
  shift_end SMALLINT CHECK (shift_end BETWEEN 0 AND 23),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT users_university_by_role CHECK (
    (role = 'admin' AND university_id IS NULL) OR
    (role <> 'admin' AND university_id IS NOT NULL)
  ),
  CONSTRAINT users_shift_pair CHECK ((shift_start IS NULL) = (shift_end IS NULL))
);

-- Stored so sessions survive a server restart; deleting a user ends their sessions.
CREATE TABLE IF NOT EXISTS refresh_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Floors a supervisor looks after. A supervisor with no rows covers the whole site.
CREATE TABLE IF NOT EXISTS supervisor_zones (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  building_id INTEGER NOT NULL REFERENCES buildings(id) ON DELETE CASCADE,
  floor SMALLINT NOT NULL,
  PRIMARY KEY (user_id, building_id, floor)
);

CREATE TABLE IF NOT EXISTS gateways (
  id SERIAL PRIMARY KEY,
  university_id INTEGER NOT NULL REFERENCES universities(id),
  building_id INTEGER REFERENCES buildings(id),
  floor SMALLINT,
  gateway_code VARCHAR(50) UNIQUE NOT NULL,
  name VARCHAR(100) NOT NULL,
  location VARCHAR(255) NOT NULL DEFAULT '',
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'maintenance')),
  api_key_hash TEXT,
  last_seen_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS devices (
  id SERIAL PRIMARY KEY,
  university_id INTEGER NOT NULL REFERENCES universities(id),
  gateway_id INTEGER REFERENCES gateways(id),
  building_id INTEGER REFERENCES buildings(id),
  floor SMALLINT,
  device_code VARCHAR(50) UNIQUE NOT NULL,
  name VARCHAR(100) NOT NULL,
  location VARCHAR(255) NOT NULL DEFAULT '',
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'maintenance')),
  api_key_hash TEXT,
  firmware_version VARCHAR(20),
  rssi SMALLINT,
  last_seen_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sensor_readings (
  id BIGSERIAL PRIMARY KEY,
  device_id INTEGER NOT NULL REFERENCES devices(id),
  temp REAL NOT NULL,
  humidity REAL NOT NULL,
  pressure REAL NOT NULL,
  gas_res REAL NOT NULL,
  pm1 REAL NOT NULL,
  pm2_5 REAL NOT NULL,
  pm10 REAL NOT NULL,
  prediction VARCHAR(10) NOT NULL CHECK (prediction IN ('normal', 'smoke', 'vape', 'spray')),
  confidence REAL NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS smoke_logs (
  id SERIAL PRIMARY KEY,
  device_id INTEGER NOT NULL REFERENCES devices(id),
  reading_id BIGINT UNIQUE NOT NULL REFERENCES sensor_readings(id),
  ended_at TIMESTAMPTZ,
  status VARCHAR(20) NOT NULL DEFAULT 'detected' CHECK (status IN ('detected', 'acknowledged', 'handled', 'false_alarm')),
  acknowledged_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  acknowledged_at TIMESTAMPTZ,
  handled_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  handled_at TIMESTAMPTZ,
  -- Set when nobody acknowledged in time and the managers were told.
  escalated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sensor_readings_device_time ON sensor_readings (device_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sensor_readings_time ON sensor_readings (created_at);
CREATE INDEX IF NOT EXISTS idx_smoke_logs_created ON smoke_logs (created_at DESC);
-- One open smoke episode per device: later smoke readings join it instead of raising new alerts.
CREATE UNIQUE INDEX IF NOT EXISTS idx_smoke_logs_open_device ON smoke_logs (device_id) WHERE ended_at IS NULL;
