CREATE TABLE IF NOT EXISTS home_settings (
  user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  housing_type TEXT NOT NULL CHECK (housing_type IN ('studio', 'apartment', 'townhouse')),
  area_ping BIGINT NOT NULL CHECK (area_ping BETWEEN 1 AND 9007199254740991),
  has_balcony_or_yard BOOLEAN NOT NULL,
  monthly_budget INTEGER NOT NULL CHECK (monthly_budget BETWEEN 0 AND 100000),
  has_activity_space BOOLEAN
);
