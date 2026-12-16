-- Tribal status is authoritative on the family HEAD person only.
-- Child rows retain a neutral, role-appropriate placeholder; APIs derive the
-- displayed value from the active HEAD. The change is recorded in audit_log.
INSERT OR IGNORE INTO batches (
  batch_id,idempotency_key,request_hash,source_sheet,change_source,
  actor_type,actor_user_id,actor_email,status,has_changes,created_at_utc
) VALUES (
  '20261217-single-source-tribal-status',
  '20261217-single-source-tribal-status',
  '20261217-single-source-tribal-status-v1',
  'MIGRATION_2026_12_17_SINGLE_SOURCE_TRIBAL_STATUS',
  'ADMIN','SYSTEM','SYSTEM_MIGRATION_20261217',NULL,
  'PENDING',1,strftime('%Y-%m-%dT%H:%M:%fZ','now')
);

INSERT INTO audit_log (
  audit_id,batch_id,operation_type,actor_type,actor_user_id,actor_email,
  change_source,table_name,record_id,family_id,person_id,deceased_parent_id,
  field_name,old_value,new_value,changed_at_utc
)
SELECT
  lower(hex(randomblob(16))),
  '20261217-single-source-tribal-status',
  'UPDATE','SYSTEM','SYSTEM_MIGRATION_20261217',NULL,
  'ADMIN','persons',p.person_id,p.family_id,p.person_id,NULL,
  'tribal_status',p.tribal_status,
  CASE WHEN p.gender='F' THEN 'NOT_APPLICABLE' ELSE 'UNKNOWN' END,
  strftime('%Y-%m-%dT%H:%M:%fZ','now')
FROM persons p
WHERE p.role='CHILD'
  AND p.tribal_status <> CASE WHEN p.gender='F' THEN 'NOT_APPLICABLE' ELSE 'UNKNOWN' END
  AND NOT EXISTS (
    SELECT 1 FROM audit_log a
    WHERE a.batch_id='20261217-single-source-tribal-status'
      AND a.record_id=p.person_id
      AND a.field_name='tribal_status'
  );

UPDATE persons
SET tribal_status=CASE WHEN gender='F' THEN 'NOT_APPLICABLE' ELSE 'UNKNOWN' END,
    version=version+1,
    updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE role='CHILD'
  AND tribal_status <> CASE WHEN gender='F' THEN 'NOT_APPLICABLE' ELSE 'UNKNOWN' END;

UPDATE batches
SET status='COMMITTED',
    has_changes=CASE WHEN EXISTS (
      SELECT 1 FROM audit_log
      WHERE batch_id='20261217-single-source-tribal-status'
    ) THEN 1 ELSE 0 END,
    completed_at_utc=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE batch_id='20261217-single-source-tribal-status';
