CREATE TABLE IF NOT EXISTS captchas (
  id TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS captchas_expires_at ON captchas (expires_at);
