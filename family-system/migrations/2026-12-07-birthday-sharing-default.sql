-- Preview FAMILY_DB only. Before this policy change all 290 existing persons had publish_birthday=0,
-- and the schema has no separate field distinguishing an explicit private choice from the former default.
-- Log the one-time policy change and set existing records to shared. Later private choices remain 0.
INSERT INTO batches(batch_id,idempotency_key,request_hash,source_sheet,change_source,actor_type,actor_user_id,actor_email,status,has_changes,created_at_utc,completed_at_utc)
VALUES('birthday-sharing-default-20261207','birthday-sharing-default-20261207','policy-default-shared-20261207','POLICY','ADMIN','SYSTEM','SYSTEM_BIRTHDAY_SHARING_DEFAULT',NULL,'COMMITTED',1,datetime('now'),datetime('now'))
ON CONFLICT(idempotency_key) DO NOTHING;
INSERT INTO audit_log(audit_id,batch_id,operation_type,actor_type,actor_user_id,actor_email,change_source,table_name,record_id,family_id,person_id,deceased_parent_id,field_name,old_value,new_value,changed_at_utc)
SELECT lower(hex(randomblob(16))),'birthday-sharing-default-20261207','UPDATE','SYSTEM','SYSTEM_BIRTHDAY_SHARING_DEFAULT',NULL,'ADMIN','persons',person_id,family_id,person_id,NULL,'publish_birthday','0','1',datetime('now')
FROM persons WHERE publish_birthday=0
AND NOT EXISTS(SELECT 1 FROM audit_log a WHERE a.batch_id='birthday-sharing-default-20261207' AND a.table_name='persons' AND a.record_id=persons.person_id AND a.field_name='publish_birthday');
UPDATE persons SET publish_birthday=1,version=version+1,updated_at=datetime('now')
WHERE publish_birthday=0
AND EXISTS(SELECT 1 FROM audit_log a WHERE a.batch_id='birthday-sharing-default-20261207' AND a.table_name='persons' AND a.record_id=persons.person_id AND a.field_name='publish_birthday');
