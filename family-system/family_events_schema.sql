PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS batches (
  batch_id TEXT PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  request_hash TEXT NOT NULL,
  source_sheet TEXT NOT NULL,
  change_source TEXT NOT NULL CHECK (change_source IN ('PERSONAL_AREA','ADMIN','SHEETS_SYNC')),
  actor_type TEXT NOT NULL CHECK (actor_type IN ('SYSTEM','ADMIN','FAMILY_USER')),
  actor_user_id TEXT NOT NULL,
  actor_email TEXT,
  status TEXT NOT NULL CHECK (status IN ('PENDING','COMMITTED','NOOP_COMMITTED')),
  has_changes INTEGER NOT NULL DEFAULT 0 CHECK (has_changes IN (0,1)),
  created_at_utc TEXT NOT NULL,
  completed_at_utc TEXT
);

CREATE TABLE IF NOT EXISTS families (
  family_id TEXT PRIMARY KEY,
  family_name TEXT NOT NULL,
  match_status TEXT NOT NULL DEFAULT 'NEEDS_REVIEW' CHECK (match_status IN ('CONFIRMED','NEEDS_REVIEW','REJECTED')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  source_timestamp TEXT,
  updated_at TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1))
);

CREATE TABLE IF NOT EXISTS persons (
  person_id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('HEAD','SPOUSE','CHILD')),
  child_index INTEGER CHECK (child_index IS NULL OR child_index BETWEEN 1 AND 9),
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  nickname TEXT,
  phone_number TEXT,
  gender TEXT NOT NULL DEFAULT 'UNKNOWN' CHECK (gender IN ('M','F','UNKNOWN')),
  tribal_status TEXT NOT NULL DEFAULT 'UNKNOWN' CHECK (tribal_status IN ('COHEN','LEVI','ISRAEL','UNKNOWN','NOT_APPLICABLE')),
  publish_birthday INTEGER NOT NULL DEFAULT 0 CHECK (publish_birthday IN (0,1)),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  updated_at TEXT NOT NULL,
  FOREIGN KEY (family_id) REFERENCES families(family_id) ON DELETE RESTRICT,
  UNIQUE (family_id, person_id),
  CHECK ((role = 'CHILD' AND child_index BETWEEN 1 AND 9) OR (role <> 'CHILD' AND child_index IS NULL))
);

CREATE TABLE IF NOT EXISTS person_birth_dates (
  person_id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  birth_gregorian_date TEXT,
  birth_hebrew_day INTEGER CHECK (birth_hebrew_day IS NULL OR birth_hebrew_day BETWEEN 1 AND 30),\n  birth_hebrew_day_text TEXT,\n  birth_hebrew_day_text TEXT,
  birth_hebrew_month TEXT CHECK (birth_hebrew_month IS NULL OR birth_hebrew_month IN ('NISSAN','IYYAR','SIVAN','TAMUZ','AV','ELUL','TISHREI','CHESHVAN','KISLEV','TEVET','SHEVAT','ADAR','ADAR_I','ADAR_II','AMBIGUOUS_ADAR')),
  birth_hebrew_year INTEGER CHECK (birth_hebrew_year IS NULL OR birth_hebrew_year BETWEEN 5000 AND 6500),\n  birth_hebrew_year_text TEXT,\n  birth_hebrew_year_text TEXT,
  date_origin TEXT NOT NULL DEFAULT 'UNKNOWN' CHECK (date_origin IN ('EXPLICIT_HEBREW','FROM_GREGORIAN','UNKNOWN')),
  born_after_sunset TEXT NOT NULL DEFAULT 'UNKNOWN' CHECK (born_after_sunset IN ('YES','NO','UNKNOWN')),
  date_status TEXT NOT NULL DEFAULT 'PARTIAL' CHECK (date_status IN ('COMPLETE','PARTIAL','NEEDS_REVIEW')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  updated_at TEXT NOT NULL,
  FOREIGN KEY (person_id,family_id) REFERENCES persons(person_id,family_id) ON DELETE RESTRICT,
  CHECK (birth_gregorian_date IS NULL OR date(birth_gregorian_date) IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS deceased_parents (
  deceased_parent_id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  parent_role TEXT NOT NULL CHECK (parent_role IN ('FATHER','MOTHER')),
  full_name TEXT NOT NULL,
  death_gregorian_date TEXT,
  death_hebrew_day INTEGER CHECK (death_hebrew_day IS NULL OR death_hebrew_day BETWEEN 1 AND 30),\n  death_hebrew_day_text TEXT,\n  death_hebrew_day_text TEXT,
  death_hebrew_month TEXT CHECK (death_hebrew_month IS NULL OR death_hebrew_month IN ('NISSAN','IYYAR','SIVAN','TAMUZ','AV','ELUL','TISHREI','CHESHVAN','KISLEV','TEVET','SHEVAT','ADAR','ADAR_I','ADAR_II','AMBIGUOUS_ADAR')),
  death_hebrew_year INTEGER CHECK (death_hebrew_year IS NULL OR death_hebrew_year BETWEEN 5000 AND 6500),\n  death_hebrew_year_text TEXT,\n  death_hebrew_year_text TEXT,
  date_origin TEXT NOT NULL DEFAULT 'UNKNOWN' CHECK (date_origin IN ('EXPLICIT_HEBREW','FROM_GREGORIAN','UNKNOWN')),
  death_after_sunset TEXT NOT NULL DEFAULT 'UNKNOWN' CHECK (death_after_sunset IN ('YES','NO','UNKNOWN')),
  date_status TEXT NOT NULL DEFAULT 'NEEDS_REVIEW' CHECK (date_status IN ('COMPLETE','PARTIAL','NEEDS_REVIEW')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  updated_at TEXT NOT NULL,
  FOREIGN KEY (family_id) REFERENCES families(family_id) ON DELETE RESTRICT,
  UNIQUE (family_id,deceased_parent_id)
);

CREATE TABLE IF NOT EXISTS parent_child_links (
  link_id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  deceased_parent_id TEXT NOT NULL,
  person_id TEXT NOT NULL,
  relation_type TEXT NOT NULL CHECK (relation_type IN ('BIOLOGICAL','GUARDIANSHIP','OTHER')),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  updated_at TEXT NOT NULL,
  FOREIGN KEY (family_id,deceased_parent_id) REFERENCES deceased_parents(family_id,deceased_parent_id) ON DELETE RESTRICT,
  FOREIGN KEY (family_id,person_id) REFERENCES persons(family_id,person_id) ON DELETE RESTRICT,
  UNIQUE (deceased_parent_id,person_id)
);

CREATE TABLE IF NOT EXISTS source_mappings (
  mapping_id TEXT PRIMARY KEY,
  source_sheet TEXT NOT NULL,
  source_anchor_key TEXT NOT NULL,
  entity_scope TEXT NOT NULL CHECK (entity_scope IN ('FAMILY','HEAD','SPOUSE','CHILD','FATHER','MOTHER')),
  source_row_number INTEGER NOT NULL CHECK (source_row_number >= 1),
  source_column_range TEXT NOT NULL,
  source_timestamp TEXT,
  family_id TEXT NOT NULL,
  person_id TEXT,
  deceased_parent_id TEXT,
  mapping_approval_status TEXT NOT NULL DEFAULT 'PENDING_REVIEW' CHECK (mapping_approval_status IN ('PENDING_REVIEW','APPROVED','REJECTED')),
  match_status TEXT NOT NULL DEFAULT 'NEEDS_REVIEW' CHECK (match_status IN ('CONFIRMED','NEEDS_REVIEW','REJECTED')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (family_id) REFERENCES families(family_id) ON DELETE RESTRICT,
  FOREIGN KEY (family_id,person_id) REFERENCES persons(family_id,person_id) ON DELETE RESTRICT,
  FOREIGN KEY (family_id,deceased_parent_id) REFERENCES deceased_parents(family_id,deceased_parent_id) ON DELETE RESTRICT,
  UNIQUE (source_sheet,source_anchor_key)
);

CREATE TABLE IF NOT EXISTS user_permissions (
  permission_id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  person_id TEXT,
  contact_email TEXT,
  google_account_email TEXT,
  approval_status TEXT NOT NULL DEFAULT 'PENDING_ADMIN' CHECK (approval_status IN ('PENDING_ADMIN','APPROVED','REVOKED')),
  can_manage_family INTEGER NOT NULL DEFAULT 0 CHECK (can_manage_family IN (0,1)),
  is_active INTEGER NOT NULL DEFAULT 0 CHECK (is_active IN (0,1)),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (family_id) REFERENCES families(family_id) ON DELETE RESTRICT,
  FOREIGN KEY (family_id,person_id) REFERENCES persons(family_id,person_id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_permissions_active_google_email
ON user_permissions(lower(google_account_email))
WHERE google_account_email IS NOT NULL AND is_active = 1 AND approval_status = 'APPROVED';

CREATE TABLE IF NOT EXISTS admin_users (
  admin_id TEXT PRIMARY KEY,
  google_account_email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_role TEXT NOT NULL DEFAULT 'ADMIN',
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  session_id TEXT PRIMARY KEY,
  principal_type TEXT NOT NULL CHECK (principal_type IN ('ADMIN','FAMILY_USER')),
  user_id TEXT NOT NULL,
  google_account_email TEXT NOT NULL COLLATE NOCASE,
  family_id TEXT,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (family_id) REFERENCES families(family_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_expiry ON auth_sessions(expires_at);

CREATE TABLE IF NOT EXISTS sync_nonces (
  nonce TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sync_nonces_expiry ON sync_nonces(expires_at);
CREATE INDEX IF NOT EXISTS idx_permissions_family ON user_permissions(family_id,approval_status,is_active);

CREATE TABLE IF NOT EXISTS audit_log (
  audit_id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL,
  operation_type TEXT NOT NULL CHECK (operation_type IN ('INSERT','UPDATE')),
  actor_type TEXT NOT NULL CHECK (actor_type IN ('SYSTEM','ADMIN','FAMILY_USER')),
  actor_user_id TEXT NOT NULL,
  actor_email TEXT,
  change_source TEXT NOT NULL CHECK (change_source IN ('PERSONAL_AREA','ADMIN','SHEETS_SYNC')),
  table_name TEXT NOT NULL,
  record_id TEXT NOT NULL,
  family_id TEXT,
  person_id TEXT,
  deceased_parent_id TEXT,
  field_name TEXT NOT NULL,
  old_value TEXT,
  new_value TEXT,
  changed_at_utc TEXT NOT NULL,
  FOREIGN KEY (batch_id) REFERENCES batches(batch_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_audit_family_time ON audit_log(family_id,changed_at_utc);
CREATE INDEX IF NOT EXISTS idx_audit_batch ON audit_log(batch_id);

CREATE TABLE IF NOT EXISTS event_occurrences (
  occurrence_id TEXT PRIMARY KEY,
  event_key TEXT NOT NULL,
  family_id TEXT NOT NULL,
  family_name TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('BIRTHDAY','YAHRZEIT')),
  event_date TEXT NOT NULL,
  hebrew_date TEXT,
  subject_role TEXT NOT NULL CHECK (subject_role IN ('HEAD','SPOUSE','CHILD','DECEASED_PARENT')),
  subject_person_id TEXT,
  subject_name TEXT,
  subject_gender TEXT CHECK (subject_gender IS NULL OR subject_gender IN ('M','F','UNKNOWN')),
  subject_age INTEGER CHECK (subject_age IS NULL OR subject_age BETWEEN 0 AND 150),
  subject_tribal_status TEXT NOT NULL DEFAULT 'UNKNOWN' CHECK (subject_tribal_status IN ('COHEN','LEVI','ISRAEL','UNKNOWN','NOT_APPLICABLE')),
  head_person_id TEXT NOT NULL,
  head_name TEXT NOT NULL,
  head_tribal_status TEXT NOT NULL DEFAULT 'UNKNOWN' CHECK (head_tribal_status IN ('COHEN','LEVI','ISRAEL','UNKNOWN','NOT_APPLICABLE')),
  calculation_status TEXT NOT NULL DEFAULT 'READY' CHECK (calculation_status IN ('READY','NEEDS_REVIEW')),
  review_reason TEXT,
  generated_at TEXT NOT NULL,
  UNIQUE(event_key,event_date),
  FOREIGN KEY (family_id) REFERENCES families(family_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_event_occurrences_date ON event_occurrences(event_date,calculation_status);
CREATE INDEX IF NOT EXISTS idx_event_occurrences_family_date ON event_occurrences(family_id,event_date);


CREATE TRIGGER IF NOT EXISTS trg_audit_log_no_update
BEFORE UPDATE ON audit_log BEGIN SELECT RAISE(ABORT,'AUDIT_LOG_IMMUTABLE_UPDATE'); END;
CREATE TRIGGER IF NOT EXISTS trg_audit_log_no_delete
BEFORE DELETE ON audit_log BEGIN SELECT RAISE(ABORT,'AUDIT_LOG_IMMUTABLE_DELETE'); END;

-- Guard rows are inserted inside the same D1 batch as every mutation.
-- Their trigger re-checks session, permission and optimistic version atomically.
CREATE TABLE IF NOT EXISTS write_guards (
  guard_id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES batches(batch_id) ON DELETE CASCADE,
  session_id TEXT NOT NULL,
  family_id TEXT NOT NULL,
  table_name TEXT NOT NULL,
  record_id TEXT NOT NULL,
  operation TEXT NOT NULL CHECK (operation IN ('INSERT','UPDATE')),
  expected_version INTEGER,
  created_at TEXT NOT NULL
);

CREATE TRIGGER IF NOT EXISTS trg_write_guard_validate
BEFORE INSERT ON write_guards
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM auth_sessions s
    WHERE s.session_id = NEW.session_id
      AND s.revoked_at IS NULL
      AND julianday(s.expires_at) > julianday(NEW.created_at)
      AND (
        (s.principal_type='ADMIN' AND EXISTS (
          SELECT 1 FROM admin_users a
          WHERE lower(a.google_account_email)=lower(s.google_account_email) AND a.is_active=1
        ))
        OR
        (s.principal_type='FAMILY_USER' AND s.family_id=NEW.family_id
          AND EXISTS (
            SELECT 1 FROM user_permissions p
            WHERE p.family_id=NEW.family_id
              AND lower(p.google_account_email)=lower(s.google_account_email)
              AND p.is_active=1 AND p.approval_status='APPROVED'
          ))
      )
  ) THEN RAISE(ABORT,'AUTHORIZATION_REVOKED') END;

  SELECT CASE WHEN NEW.operation='UPDATE' AND NEW.table_name='families' AND NOT EXISTS
    (SELECT 1 FROM families WHERE family_id=NEW.record_id AND version=NEW.expected_version AND family_id=NEW.family_id)
    THEN RAISE(ABORT,'STALE_VERSION_CONFLICT') END;
  SELECT CASE WHEN NEW.operation='UPDATE' AND NEW.table_name='persons' AND NOT EXISTS
    (SELECT 1 FROM persons WHERE person_id=NEW.record_id AND version=NEW.expected_version AND family_id=NEW.family_id)
    THEN RAISE(ABORT,'STALE_VERSION_CONFLICT') END;
  SELECT CASE WHEN NEW.operation='UPDATE' AND NEW.table_name='person_birth_dates' AND NOT EXISTS
    (SELECT 1 FROM person_birth_dates WHERE person_id=NEW.record_id AND version=NEW.expected_version AND family_id=NEW.family_id)
    THEN RAISE(ABORT,'STALE_VERSION_CONFLICT') END;
  SELECT CASE WHEN NEW.operation='UPDATE' AND NEW.table_name='deceased_parents' AND NOT EXISTS
    (SELECT 1 FROM deceased_parents WHERE deceased_parent_id=NEW.record_id AND version=NEW.expected_version AND family_id=NEW.family_id)
    THEN RAISE(ABORT,'STALE_VERSION_CONFLICT') END;
  SELECT CASE WHEN NEW.operation='UPDATE' AND NEW.table_name='parent_child_links' AND NOT EXISTS
    (SELECT 1 FROM parent_child_links WHERE link_id=NEW.record_id AND version=NEW.expected_version AND family_id=NEW.family_id)
    THEN RAISE(ABORT,'STALE_VERSION_CONFLICT') END;
  SELECT CASE WHEN NEW.operation='UPDATE' AND NEW.table_name='source_mappings' AND NOT EXISTS
    (SELECT 1 FROM source_mappings WHERE mapping_id=NEW.record_id AND version=NEW.expected_version AND family_id=NEW.family_id)
    THEN RAISE(ABORT,'STALE_VERSION_CONFLICT') END;
  SELECT CASE WHEN NEW.operation='UPDATE' AND NEW.table_name='user_permissions' AND NOT EXISTS
    (SELECT 1 FROM user_permissions WHERE permission_id=NEW.record_id AND version=NEW.expected_version AND family_id=NEW.family_id)
    THEN RAISE(ABORT,'STALE_VERSION_CONFLICT') END;
END;


-- Family users must have can_manage_family=1 for any guarded write.
CREATE TRIGGER IF NOT EXISTS trg_write_guard_require_family_manager
BEFORE INSERT ON write_guards
WHEN EXISTS (
  SELECT 1 FROM auth_sessions s WHERE s.session_id=NEW.session_id AND s.principal_type='FAMILY_USER'
)
AND NOT EXISTS (
  SELECT 1 FROM auth_sessions s
  JOIN user_permissions p ON p.family_id=s.family_id AND lower(p.google_account_email)=lower(s.google_account_email)
  WHERE s.session_id=NEW.session_id AND s.principal_type='FAMILY_USER'
    AND s.family_id=NEW.family_id AND s.revoked_at IS NULL
    AND julianday(s.expires_at)>julianday(NEW.created_at)
    AND p.is_active=1 AND p.approval_status='APPROVED' AND p.can_manage_family=1
)
BEGIN SELECT RAISE(ABORT,'FAMILY_MANAGER_REQUIRED'); END;


-- One-time nonce used by Google Identity Services ID-token login.
CREATE TABLE IF NOT EXISTS google_auth_nonces (
  nonce_hash TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_google_auth_nonces_expiry ON google_auth_nonces(expires_at);


-- Staging and review tables for atomic annual event regeneration.
CREATE TABLE IF NOT EXISTS event_occurrences_stage (
  generation_id TEXT NOT NULL,
  occurrence_id TEXT NOT NULL,
  event_key TEXT NOT NULL,
  family_id TEXT NOT NULL,
  family_name TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('BIRTHDAY','YAHRZEIT')),
  event_date TEXT NOT NULL,
  hebrew_date TEXT,
  subject_role TEXT NOT NULL,
  subject_person_id TEXT,
  subject_name TEXT,
  subject_gender TEXT,
  subject_age INTEGER,
  subject_tribal_status TEXT NOT NULL DEFAULT 'UNKNOWN',
  head_person_id TEXT NOT NULL,
  head_name TEXT NOT NULL,
  head_tribal_status TEXT NOT NULL DEFAULT 'UNKNOWN',
  calculation_status TEXT NOT NULL,
  review_reason TEXT,
  generated_at TEXT NOT NULL,
  PRIMARY KEY (generation_id,occurrence_id)
);

CREATE TABLE IF NOT EXISTS event_calculation_reviews (
  review_id TEXT PRIMARY KEY,
  event_key TEXT NOT NULL,
  family_id TEXT NOT NULL,
  family_name TEXT NOT NULL,
  event_type TEXT NOT NULL,
  subject_role TEXT NOT NULL,
  subject_name TEXT,
  source_date TEXT,
  reason TEXT NOT NULL,
  generated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_event_reviews_family_time ON event_calculation_reviews(family_id,generated_at);

CREATE TABLE IF NOT EXISTS event_calculation_reviews_stage (
  generation_id TEXT NOT NULL,
  review_id TEXT NOT NULL,
  event_key TEXT NOT NULL,
  family_id TEXT NOT NULL,
  family_name TEXT NOT NULL,
  event_type TEXT NOT NULL,
  subject_role TEXT NOT NULL,
  subject_name TEXT,
  source_date TEXT,
  reason TEXT NOT NULL,
  generated_at TEXT NOT NULL,
  PRIMARY KEY (generation_id,review_id)
);

CREATE TABLE IF NOT EXISTS event_generation_runs (
  generation_id TEXT PRIMARY KEY,
  started_at TEXT NOT NULL,
  completed_at TEXT,
  status TEXT NOT NULL CHECK (status IN ('RUNNING','COMPLETED','FAILED','SUPERSEDED')),
  occurrence_count INTEGER NOT NULL DEFAULT 0,
  review_count INTEGER NOT NULL DEFAULT 0,
  error_code TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_event_generation_one_running ON event_generation_runs(status) WHERE status='RUNNING';
