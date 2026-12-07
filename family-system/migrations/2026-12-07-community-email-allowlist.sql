-- Apply only to the isolated Preview FAMILY_DB.
-- Email-only login allowlist. No names, phone numbers, addresses or family data are stored here.
CREATE TABLE IF NOT EXISTS community_login_allowlist (
  email TEXT PRIMARY KEY COLLATE NOCASE,
  source_sheet TEXT NOT NULL,
  source_row INTEGER NOT NULL,
  imported_at TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1))
);
CREATE INDEX IF NOT EXISTS idx_community_allowlist_active ON community_login_allowlist(is_active,email);
-- Separate session store for allowlisted members who have not yet received family-specific permissions.
CREATE TABLE IF NOT EXISTS community_auth_sessions (
  session_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  google_account_email TEXT NOT NULL COLLATE NOCASE,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL
);
