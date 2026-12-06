CREATE TABLE IF NOT EXISTS universities (
  id SERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,           -- tên trường
  code VARCHAR(20) UNIQUE NOT NULL,     -- mã trường viết tắt, không đc trùng
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Tài khoản đăng nhập, mỗi tài khoản thuộc một trường
-- admin: mình, không thuộc trường nào
-- manager, supervisor: thuộc một trường
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  university_id INTEGER REFERENCES universities(id), -- admin để trống; cán bộ quản lý, giám thị bắt buộc có
  username VARCHAR(50) UNIQUE NOT NULL,
  full_name VARCHAR(100) NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'supervisor'
    CHECK (role IN ('admin', 'manager', 'supervisor')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- admin không thuộc trường nào; manager, supervisor phải thuộc một trường
  CONSTRAINT users_university_by_role CHECK (
    (role = 'admin' AND university_id IS NULL)
    OR (role <> 'admin' AND university_id IS NOT NULL)
  )
);