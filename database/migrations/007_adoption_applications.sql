-- Story 7：領養申請
-- 申請送出時把測驗成績和居家條件存成快照，會員之後改設定不影響這筆申請。
-- 同一位會員對同一隻動物只能申請一次（user_id + animal_id 唯一）。
BEGIN;

CREATE TABLE IF NOT EXISTS adoption_applications (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  animal_id INTEGER NOT NULL REFERENCES animals(id) ON DELETE CASCADE,
  quiz_score INTEGER NOT NULL,
  quiz_total INTEGER NOT NULL,
  home_settings JSONB NOT NULL,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT adoption_applications_user_animal_unique UNIQUE (user_id, animal_id)
);

CREATE INDEX IF NOT EXISTS adoption_applications_submitted_idx
  ON adoption_applications (submitted_at DESC, id DESC);

COMMIT;
