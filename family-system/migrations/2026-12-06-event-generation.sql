-- Apply only to the isolated Preview FAMILY_DB.
-- Supports atomic replacement of annual event occurrences and a private review queue.
CREATE TABLE IF NOT EXISTS event_occurrences_stage (
 generation_id TEXT NOT NULL, occurrence_id TEXT NOT NULL, event_key TEXT NOT NULL,
 family_id TEXT NOT NULL, family_name TEXT NOT NULL,
 event_type TEXT NOT NULL CHECK(event_type IN ('BIRTHDAY','YAHRZEIT')),
 event_date TEXT NOT NULL, hebrew_date TEXT, subject_role TEXT NOT NULL,
 subject_person_id TEXT, subject_name TEXT, subject_gender TEXT, subject_age INTEGER,
 subject_tribal_status TEXT NOT NULL DEFAULT 'UNKNOWN',
 head_person_id TEXT NOT NULL, head_name TEXT NOT NULL,
 head_tribal_status TEXT NOT NULL DEFAULT 'UNKNOWN',
 calculation_status TEXT NOT NULL, review_reason TEXT, generated_at TEXT NOT NULL,
 PRIMARY KEY(generation_id,occurrence_id)
);
CREATE TABLE IF NOT EXISTS event_calculation_reviews (
 review_id TEXT PRIMARY KEY, event_key TEXT NOT NULL, family_id TEXT NOT NULL,
 family_name TEXT NOT NULL, event_type TEXT NOT NULL, subject_role TEXT NOT NULL,
 subject_name TEXT, source_date TEXT, reason TEXT NOT NULL, generated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_event_reviews_family_time ON event_calculation_reviews(family_id,generated_at);
CREATE TABLE IF NOT EXISTS event_calculation_reviews_stage (
 generation_id TEXT NOT NULL, review_id TEXT NOT NULL, event_key TEXT NOT NULL,
 family_id TEXT NOT NULL, family_name TEXT NOT NULL, event_type TEXT NOT NULL,
 subject_role TEXT NOT NULL, subject_name TEXT, source_date TEXT,
 reason TEXT NOT NULL, generated_at TEXT NOT NULL,
 PRIMARY KEY(generation_id,review_id)
);
CREATE TABLE IF NOT EXISTS event_generation_runs (
 generation_id TEXT PRIMARY KEY, started_at TEXT NOT NULL, completed_at TEXT,
 status TEXT NOT NULL CHECK(status IN ('RUNNING','COMPLETED','FAILED','SUPERSEDED')),
 occurrence_count INTEGER NOT NULL DEFAULT 0, review_count INTEGER NOT NULL DEFAULT 0,
 error_code TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_event_generation_one_running ON event_generation_runs(status) WHERE status='RUNNING';
