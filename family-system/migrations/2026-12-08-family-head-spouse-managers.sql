-- HEAD and SPOUSE are always active family managers when their login is approved.
-- Child accounts and other roles do not receive management rights.
-- Safe to run repeatedly; existing changes are recorded in the immutable audit log.
PRAGMA foreign_keys = ON;

INSERT OR IGNORE INTO batches(batch_id,idempotency_key,request_hash,source_sheet,change_source,actor_type,actor_user_id,actor_email,status,has_changes,created_at_utc)
SELECT 'family-head-spouse-managers-20261208','family-head-spouse-managers-20261208','family-head-spouse-managers-20261208','ACCESS_POLICY','ADMIN','SYSTEM','SYSTEM_FAMILY_MANAGER_POLICY',NULL,'PENDING',1,datetime('now')
WHERE EXISTS (SELECT 1 FROM user_permissions u JOIN persons p ON p.person_id=u.person_id WHERE u.can_manage_family<>1 AND u.approval_status='APPROVED' AND u.is_active=1 AND p.role IN ('HEAD','SPOUSE'));

INSERT INTO audit_log(audit_id,batch_id,operation_type,actor_type,actor_user_id,actor_email,change_source,table_name,record_id,family_id,person_id,deceased_parent_id,field_name,old_value,new_value,changed_at_utc)
SELECT lower(hex(randomblob(16))),'family-head-spouse-managers-20261208','UPDATE','SYSTEM','SYSTEM_FAMILY_MANAGER_POLICY',NULL,'ADMIN','user_permissions',u.permission_id,u.family_id,u.person_id,NULL,'can_manage_family',CAST(u.can_manage_family AS TEXT),'1',datetime('now')
FROM user_permissions u JOIN persons p ON p.person_id=u.person_id
WHERE u.can_manage_family<>1 AND u.approval_status='APPROVED' AND u.is_active=1 AND p.role IN ('HEAD','SPOUSE')
AND NOT EXISTS (SELECT 1 FROM audit_log a WHERE a.batch_id='family-head-spouse-managers-20261208' AND a.table_name='user_permissions' AND a.record_id=u.permission_id AND a.field_name='can_manage_family');

UPDATE user_permissions SET can_manage_family=1,version=version+1,updated_at=datetime('now')
WHERE can_manage_family<>1 AND approval_status='APPROVED' AND is_active=1
AND person_id IN (SELECT person_id FROM persons WHERE role IN ('HEAD','SPOUSE'));
UPDATE batches SET status='COMMITTED',completed_at_utc=datetime('now') WHERE batch_id='family-head-spouse-managers-20261208' AND status='PENDING';
