-- Apply only to the isolated Preview FAMILY_DB.
-- One-time nonce for Google Identity Services ID-token login.
CREATE TABLE IF NOT EXISTS google_auth_nonces (
  nonce_hash TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_google_auth_nonces_expiry ON google_auth_nonces(expires_at);
