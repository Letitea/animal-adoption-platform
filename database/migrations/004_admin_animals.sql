-- Story 4：管理員新增／編輯／下架動物、系統管理員
BEGIN;

-- 系統管理員：role 仍為 admin，另外以 is_system_admin 標記，全系統只能有一位
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS is_system_admin BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_system_admin_is_admin') THEN
    ALTER TABLE users ADD CONSTRAINT users_system_admin_is_admin
      CHECK (NOT is_system_admin OR role = 'admin');
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS users_single_system_admin
  ON users (is_system_admin) WHERE is_system_admin;

-- 動物：選填「性格」、樂觀鎖版本號、最後修改時間
ALTER TABLE animals
  ADD COLUMN IF NOT EXISTS personality TEXT,
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- 每月預估花費：0 到 100,000 的整數（與 Story 3 預算同規則）
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'animals_monthly_cost_range') THEN
    ALTER TABLE animals ADD CONSTRAINT animals_monthly_cost_range
      CHECK (monthly_cost BETWEEN 0 AND 100000);
  END IF;
END $$;

-- 操作紀錄：誰、什麼時間、改了什麼
CREATE TABLE IF NOT EXISTS animal_audit_log (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  animal_id INTEGER NOT NULL REFERENCES animals(id),
  actor_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (action IN ('create', 'update', 'status')),
  changes JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS animal_audit_log_animal ON animal_audit_log (animal_id, created_at);

COMMIT;
