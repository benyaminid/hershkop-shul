-- Birthday sharing is private unless a family manager explicitly opts in.
-- Safe to run repeatedly. Existing shared records are switched off and audited.
PRAGMA foreign_keys = ON;

INSERT OR IGNORE INTO batches(batch_id,idempotency_key,request_hash,source_sheet,change_source,actor_type,actor_user_id,actor_email,status,has_changes,created_at_utc)
SELECT 'birthday-sharing-opt-in-20261208','birthday-sharing-opt-in-20261208','birthday-sharing-opt-in-20261208','PRIVACY_POLICY','ADMIN','SYSTEM','SYSTEM_BIRTHDAY_PRIVACY_POLICY',NULL,'PENDING',1,datetime('now')
WHERE EXISTS (SELECT 1 FROM persons WHERE publish_birthday<>0);

INSERT INTO audit_log(audit_id,batch_id,operation_type,actor_type,actor_user_id,actor_email,change_source,table_name,record_id,family_id,person_id,deceased_parent_id,field_name,old_value,new_value,changed_at_utc)
SELECT lower(hex(randomblob(16))),'birthday-sharing-opt-in-20261208','UPDATE','SYSTEM','SYSTEM_BIRTHDAY_PRIVACY_POLICY',NULL,'ADMIN','persons',p.person_id,p.family_id,p.person_id,NULL,'publish_birthday',CAST(p.publish_birthday AS TEXT),'0',datetime('now')
FROM persons p
WHERE p.publish_birthday<>0
AND NOT EXISTS (SELECT 1 FROM audit_log a WHERE a.batch_id='birthday-sharing-opt-in-20261208' AND a.table_name='persons' AND a.record_id=p.person_id AND a.field_name='publish_birthday');

UPDATE persons SET publish_birthday=0,version=version+1,updated_at=datetime('now') WHERE publish_birthday<>0;
UPDATE batches SET status='COMMITTED',completed_at_utc=datetime('now') WHERE batch_id='birthday-sharing-opt-in-20261208' AND status='PENDING';
