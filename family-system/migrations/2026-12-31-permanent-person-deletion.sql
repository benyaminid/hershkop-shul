-- Permanent family-person deletion: non-PII tombstones prevent source re-import.
CREATE TABLE IF NOT EXISTS person_deletion_tombstones (
  person_id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  deletion_id TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);

DROP TRIGGER IF EXISTS trg_persons_block_deleted_reinsert;
CREATE TRIGGER trg_persons_block_deleted_reinsert
BEFORE INSERT ON persons
WHEN EXISTS (
  SELECT 1 FROM person_deletion_tombstones t
  WHERE t.person_id=NEW.person_id AND t.family_id=NEW.family_id
)
BEGIN
  SELECT RAISE(ABORT,'PERSON_PERMANENTLY_DELETED');
END;

-- Keep audit history, but permit a narrowly-scoped irreversible PII redaction.
DROP TRIGGER IF EXISTS trg_audit_log_no_update;
CREATE TRIGGER trg_audit_log_no_update
BEFORE UPDATE ON audit_log
WHEN NOT (
  OLD.audit_id IS NEW.audit_id
  AND OLD.batch_id IS NEW.batch_id
  AND OLD.operation_type IS NEW.operation_type
  AND OLD.actor_type IS NEW.actor_type
  AND OLD.change_source IS NEW.change_source
  AND OLD.table_name IS NEW.table_name
  AND OLD.family_id IS NEW.family_id
  AND OLD.deceased_parent_id IS NEW.deceased_parent_id
  AND OLD.changed_at_utc IS NEW.changed_at_utc
  AND (
    (NEW.person_id IS NULL
      AND NEW.record_id='[REDACTED]'
      AND NEW.field_name='[REDACTED]'
      AND NEW.old_value IS NULL
      AND NEW.new_value IS NULL)
    OR
    (NEW.person_id IS OLD.person_id
      AND NEW.record_id IS OLD.record_id
      AND NEW.field_name IS OLD.field_name
      AND NEW.old_value IS OLD.old_value
      AND NEW.new_value IS OLD.new_value)
  )
  AND (NEW.actor_email IS OLD.actor_email OR NEW.actor_email IS NULL)
  AND (NEW.actor_user_id IS OLD.actor_user_id OR NEW.actor_user_id='[REDACTED]')
)
BEGIN
  SELECT RAISE(ABORT,'AUDIT_LOG_IMMUTABLE_UPDATE');
END;

-- A generation already in progress must not re-stage a deleted person's data.
DROP TRIGGER IF EXISTS trg_event_occurrences_stage_skip_deleted_person;
CREATE TRIGGER trg_event_occurrences_stage_skip_deleted_person
BEFORE INSERT ON event_occurrences_stage
WHEN NEW.subject_person_id IS NOT NULL
  AND EXISTS (SELECT 1 FROM person_deletion_tombstones t WHERE t.person_id=NEW.subject_person_id)
BEGIN
  SELECT RAISE(IGNORE);
END;

DROP TRIGGER IF EXISTS trg_event_occurrences_skip_deleted_person;
CREATE TRIGGER trg_event_occurrences_skip_deleted_person
BEFORE INSERT ON event_occurrences
WHEN NEW.subject_person_id IS NOT NULL
  AND EXISTS (SELECT 1 FROM person_deletion_tombstones t WHERE t.person_id=NEW.subject_person_id)
BEGIN
  SELECT RAISE(IGNORE);
END;

DROP TRIGGER IF EXISTS trg_event_reviews_stage_skip_deleted_person;
CREATE TRIGGER trg_event_reviews_stage_skip_deleted_person
BEFORE INSERT ON event_calculation_reviews_stage
WHEN EXISTS (
  SELECT 1 FROM person_deletion_tombstones t
  WHERE NEW.event_key='BIRTHDAY:'||t.person_id
)
BEGIN
  SELECT RAISE(IGNORE);
END;

DROP TRIGGER IF EXISTS trg_event_reviews_skip_deleted_person;
CREATE TRIGGER trg_event_reviews_skip_deleted_person
BEFORE INSERT ON event_calculation_reviews
WHEN EXISTS (
  SELECT 1 FROM person_deletion_tombstones t
  WHERE NEW.event_key='BIRTHDAY:'||t.person_id
)
BEGIN
  SELECT RAISE(IGNORE);
END;
