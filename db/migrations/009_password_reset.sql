BEGIN;
CREATE TABLE IF NOT EXISTS password_resets (
  user_id uuid PRIMARY KEY REFERENCES establishment_users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS password_reset_rate (
  ip_hash text NOT NULL,
  bucket bigint NOT NULL,
  attempts integer NOT NULL DEFAULT 1,
  PRIMARY KEY (ip_hash, bucket)
);
CREATE INDEX IF NOT EXISTS password_reset_rate_bucket_idx ON password_reset_rate(bucket);
COMMIT;
