-- Passkey credentials and short-lived WebAuthn challenges.
CREATE TABLE IF NOT EXISTS passkey_credentials (
  credential_id TEXT PRIMARY KEY,
  user_email TEXT NOT NULL COLLATE NOCASE,
  user_handle TEXT NOT NULL,
  public_key_x TEXT NOT NULL,
  public_key_y TEXT NOT NULL,
  sign_count INTEGER NOT NULL DEFAULT 0,
  transports TEXT,
  created_at TEXT NOT NULL,
  last_used_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_passkey_user_email ON passkey_credentials(lower(user_email));
CREATE TABLE IF NOT EXISTS webauthn_challenges (
  challenge TEXT PRIMARY KEY,
  purpose TEXT NOT NULL CHECK (purpose IN ('REGISTER','LOGIN')),
  user_email TEXT COLLATE NOCASE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
