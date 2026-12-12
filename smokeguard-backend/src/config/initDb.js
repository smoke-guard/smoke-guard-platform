import pool from './db.js';

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS universities (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    code VARCHAR(20) UNIQUE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    university_id INTEGER REFERENCES universities(id),
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'supervisor' CHECK (role IN ('admin', 'manager', 'supervisor')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT users_university_by_role CHECK (
      (role = 'admin' AND university_id IS NULL) OR
      (role <> 'admin' AND university_id IS NOT NULL)
    )
  );

  CREATE TABLE IF NOT EXISTS gateways (
    id SERIAL PRIMARY KEY,
    university_id INTEGER NOT NULL REFERENCES universities(id),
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
    device_code VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    location VARCHAR(255) NOT NULL DEFAULT '',
    status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'maintenance')),
    api_key_hash TEXT,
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
    reading_id BIGINT UNIQUE NOT NULL REFERENCES sensor_readings(id),
    ended_at TIMESTAMPTZ,
    status VARCHAR(20) NOT NULL DEFAULT 'detected' CHECK (status IN ('detected', 'handled', 'false_alarm')),
    handled_by INTEGER REFERENCES users(id),
    handled_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  CREATE INDEX IF NOT EXISTS idx_sensor_readings_device_time ON sensor_readings (device_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_smoke_logs_created ON smoke_logs (created_at DESC);
`;

export const initDatabase = async () => {
  try {
    await pool.query('SELECT NOW()');
    console.log('Đã kết nối PostgreSQL thành công');
    await pool.query(SCHEMA_SQL);
    console.log('Đã khởi tạo đủ 6 bảng và index cho SmokeGuard');
  } catch (error) {
    console.error('Lỗi khởi tạo bảng CSDL:', error);
    throw error;
  }
};