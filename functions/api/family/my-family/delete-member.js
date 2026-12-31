import{json,sameOrigin}from "../../../_lib/admin-auth.js";
import{principal,emailFor}from "../../../_family/google_auth.js";

const lowerEmail=value=>String(value||"").trim().toLowerCase();

export async function onRequest({request,env}){
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(!sameOrigin(request))return json({error:"בקשה לא מורשית"},403);
 const actor=await principal(request,env);
 if(!actor||!["FAMILY_USER","ADMIN"].includes(actor.type))return json({error:"נדרשת התחברות"},401);
 const db=env.FAMILY_DB;
 if(!db)return json({error:"מאגר המשפחות אינו זמין"},503);

 let body;try{body=await request.json()}catch{return json({error:"נתונים לא תקינים"},400)}
 if(body?.confirm!=="DELETE_PERSON_PERMANENTLY"||typeof body.personId!=="string"||!Number.isInteger(body.personVersion))return json({error:"אישור המחיקה או פרטי הרשומה חסרים"},400);
 let familyId=actor.type==="ADMIN"?String(body.familyId||"").trim():actor.familyId;
 // Admin requests may come from an older cached page that omits familyId.
 // Resolve it from the target person, then retain the existing person/family ownership check below.
 if(actor.type==="ADMIN"&&!familyId){
  const target=await db.prepare("SELECT family_id FROM persons WHERE person_id=?").bind(body.personId).first();
  familyId=String(target?.family_id||"").trim();
 }
 if(!familyId)return json({error:"לא ניתן לזהות את המשפחה של איש הקשר"},400);
 if(actor.type!=="ADMIN"){
  const email=lowerEmail(await emailFor(request,env));
  const manager=email?await db.prepare("SELECT permission_id FROM user_permissions WHERE family_id=? AND lower(google_account_email)=? AND approval_status='APPROVED' AND is_active=1 AND can_manage_family=1 LIMIT 1").bind(familyId,email).first():null;
  if(!manager)return json({error:"נדרשת הרשאת מנהל משפחה"},403);
 }

 try{
  const person=await db.prepare("SELECT person_id,family_id,role,version,is_active,first_name,last_name FROM persons WHERE person_id=? AND family_id=?").bind(body.personId,familyId).first();
  if(!person)return json({error:"איש הקשר אינו קיים במשפחה"},404);
  if(actor.type!=="ADMIN"&&["HEAD","SPOUSE"].includes(person.role))return json({error:"לא ניתן למחוק לצמיתות ראש בית אב או בן/בת זוג ממסך ניהול המשפחה"},403);
  if(actor.type==="ADMIN"&&Number(person.is_active)!==0)return json({error:"ממסך זה ניתן למחוק רק אנשי קשר שהוסרו מהמשפחה"},403);
  if(Number(person.version)!==body.personVersion)return json({error:"פרטי איש הקשר השתנו. רענן את העמוד ונסה שוב."},409);
  const existing=await db.prepare("SELECT deletion_id FROM person_deletion_tombstones WHERE person_id=?").bind(body.personId).first();
  if(existing)return json({error:"קיימת כבר רשומת מחיקה קבועה עבור איש הקשר"},409);

  const permissions=await db.prepare("SELECT permission_id,contact_email,google_account_email FROM user_permissions WHERE family_id=? AND person_id=?").bind(familyId,body.personId).all();
  const emails=[...new Set((permissions.results||[]).flatMap(p=>[lowerEmail(p.contact_email),lowerEmail(p.google_account_email)]).filter(Boolean))];
  const exclusiveEmails=[],exclusiveUserIds=[];
  for(const email of emails){
   const [otherPermission,admin,allowlisted]=await Promise.all([
    db.prepare("SELECT permission_id FROM user_permissions WHERE (lower(google_account_email)=? OR lower(contact_email)=?) AND is_active=1 AND approval_status='APPROVED' AND NOT(family_id=? AND person_id=?) LIMIT 1").bind(email,email,familyId,body.personId).first(),
    db.prepare("SELECT admin_id FROM admin_users WHERE lower(google_account_email)=? AND is_active=1 LIMIT 1").bind(email).first(),
    db.prepare("SELECT email FROM community_login_allowlist WHERE lower(email)=? AND is_active=1 LIMIT 1").bind(email).first()
   ]);
   if(!otherPermission&&!admin&&!allowlisted){
    exclusiveEmails.push(email);
    const sessions=await db.prepare("SELECT DISTINCT user_id FROM auth_sessions WHERE principal_type='FAMILY_USER' AND family_id=? AND lower(google_account_email)=?").bind(familyId,email).all();
    for(const row of sessions.results||[])if(row.user_id)exclusiveUserIds.push(String(row.user_id));
   }
  }
  const userIds=[...new Set(exclusiveUserIds)];
  const emailPlaceholders=exclusiveEmails.map(()=>"?").join(",");
  const userPlaceholders=userIds.map(()=>"?").join(",");
  const now=new Date().toISOString(),deletionId=crypto.randomUUID();
  const statements=[
   db.prepare("INSERT INTO batches(batch_id,idempotency_key,request_hash,source_sheet,change_source,actor_type,actor_user_id,actor_email,status,has_changes,created_at_utc,completed_at_utc) VALUES(?,?,?,?,?,'SYSTEM','SYSTEM_PERMANENT_DELETION',NULL,'COMMITTED',1,?,?)").bind(deletionId,"PERSON_DELETE:"+deletionId,deletionId,"FAMILY_MEMBER_PERMANENT_DELETION","PERSONAL_AREA",now,now),
   db.prepare("INSERT INTO audit_log(audit_id,batch_id,operation_type,actor_type,actor_user_id,actor_email,change_source,table_name,record_id,family_id,person_id,deceased_parent_id,field_name,old_value,new_value,changed_at_utc) VALUES(?,?,'UPDATE','SYSTEM','SYSTEM_PERMANENT_DELETION',NULL,'PERSONAL_AREA','persons',?,?,NULL,NULL,'permanent_delete',NULL,NULL,?)").bind(crypto.randomUUID(),deletionId,deletionId,familyId,now),
   db.prepare("INSERT INTO person_deletion_tombstones(person_id,family_id,deletion_id,created_at) VALUES(?,?,?,?)").bind(body.personId,familyId,deletionId,now),
   db.prepare("DELETE FROM person_birth_dates WHERE person_id=? AND family_id=?").bind(body.personId,familyId),
   db.prepare("DELETE FROM parent_child_links WHERE person_id=? AND family_id=?").bind(body.personId,familyId),
   db.prepare("UPDATE source_mappings SET person_id=NULL,mapping_approval_status='REJECTED',match_status='REJECTED',version=version+1,updated_at=? WHERE family_id=? AND person_id=?").bind(now,familyId,body.personId),
   db.prepare("DELETE FROM event_occurrences WHERE subject_person_id=? OR event_key=?").bind(body.personId,"BIRTHDAY:"+body.personId),
   db.prepare("DELETE FROM event_occurrences_stage WHERE subject_person_id=? OR event_key=?").bind(body.personId,"BIRTHDAY:"+body.personId),
   db.prepare("DELETE FROM event_calculation_reviews WHERE event_key=?").bind("BIRTHDAY:"+body.personId),
   db.prepare("DELETE FROM event_calculation_reviews_stage WHERE event_key=?").bind("BIRTHDAY:"+body.personId),
   db.prepare("DELETE FROM user_permissions WHERE family_id=? AND person_id=?").bind(familyId,body.personId)
  ];
  let emailSql="",userSql="";
  if(exclusiveEmails.length)emailSql=" OR lower(actor_email) IN ("+emailPlaceholders+")";
  if(userIds.length)userSql=" OR actor_user_id IN ("+userPlaceholders+")";
  statements.push(db.prepare("UPDATE audit_log SET person_id=CASE WHEN person_id=? THEN NULL ELSE person_id END,record_id=CASE WHEN person_id=? OR record_id=? THEN '[REDACTED]' ELSE record_id END,field_name=CASE WHEN person_id=? OR record_id=? THEN '[REDACTED]' ELSE field_name END,old_value=CASE WHEN person_id=? OR record_id=? THEN NULL ELSE old_value END,new_value=CASE WHEN person_id=? OR record_id=? THEN NULL ELSE new_value END,actor_email=CASE WHEN lower(actor_email) IN ("+(exclusiveEmails.length?emailPlaceholders:"'__none__'")+") THEN NULL ELSE actor_email END,actor_user_id=CASE WHEN actor_user_id IN ("+(userIds.length?userPlaceholders:"'__none__'")+") THEN '[REDACTED]' ELSE actor_user_id END WHERE person_id=? OR record_id=?"+emailSql+userSql).bind(body.personId,body.personId,body.personId,body.personId,body.personId,body.personId,body.personId,body.personId,body.personId,...exclusiveEmails,...userIds,body.personId,body.personId,...(exclusiveEmails.length?exclusiveEmails:[]),...(userIds.length?userIds:[])));
  if(exclusiveEmails.length){
   statements.push(db.prepare("UPDATE batches SET actor_email=NULL,actor_user_id=CASE WHEN actor_user_id IN ("+(userIds.length?userPlaceholders:"'__none__'")+") THEN '[REDACTED]' ELSE actor_user_id END WHERE lower(actor_email) IN ("+emailPlaceholders+") OR actor_user_id IN ("+(userIds.length?userPlaceholders:"'__none__'")+")").bind(...exclusiveEmails,...userIds,...(userIds.length?userIds:[])));
   statements.push(db.prepare("DELETE FROM community_auth_sessions WHERE lower(google_account_email) IN ("+emailPlaceholders+")").bind(...exclusiveEmails));
   const optionalTables=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('passkey_credentials','webauthn_challenges')").all();
   const available=new Set((optionalTables.results||[]).map(x=>x.name));
   if(available.has("passkey_credentials"))statements.push(db.prepare("DELETE FROM passkey_credentials WHERE lower(user_email) IN ("+emailPlaceholders+")").bind(...exclusiveEmails));
   if(available.has("webauthn_challenges"))statements.push(db.prepare("DELETE FROM webauthn_challenges WHERE lower(user_email) IN ("+emailPlaceholders+")").bind(...exclusiveEmails));
  }
  if(emails.length){
   const placeholders=emails.map(()=>"?").join(",");
   statements.push(db.prepare("DELETE FROM auth_sessions WHERE principal_type='FAMILY_USER' AND family_id=? AND lower(google_account_email) IN ("+placeholders+")").bind(familyId,...emails));
  }
  statements.push(db.prepare("DELETE FROM persons WHERE person_id=? AND family_id=? AND version=?").bind(body.personId,familyId,body.personVersion));
  await db.batch(statements);

  const [remainingPerson,remainingBirth,remainingLinks,remainingPermissions,remainingMappings,remainingEvents,remainingAudit]=await Promise.all([
   db.prepare("SELECT COUNT(*) AS n FROM persons WHERE person_id=?").bind(body.personId).first(),
   db.prepare("SELECT COUNT(*) AS n FROM person_birth_dates WHERE person_id=?").bind(body.personId).first(),
   db.prepare("SELECT COUNT(*) AS n FROM parent_child_links WHERE person_id=?").bind(body.personId).first(),
   db.prepare("SELECT COUNT(*) AS n FROM user_permissions WHERE person_id=?").bind(body.personId).first(),
   db.prepare("SELECT COUNT(*) AS n FROM source_mappings WHERE person_id=?").bind(body.personId).first(),
   db.prepare("SELECT (SELECT COUNT(*) FROM event_occurrences WHERE subject_person_id=?)+(SELECT COUNT(*) FROM event_occurrences_stage WHERE subject_person_id=?) AS n").bind(body.personId,body.personId).first(),
   db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE person_id=? OR record_id=?").bind(body.personId,body.personId).first()
  ]);
  const residual=[remainingPerson,remainingBirth,remainingLinks,remainingPermissions,remainingMappings,remainingEvents,remainingAudit].some(x=>Number(x?.n)>0);
  if(residual)return json({error:"המחיקה בוצעה אך בדיקת הניקוי מצאה הפניות שנותרו. נדרשת בדיקה נוספת."},500);
  return json({ok:true,deleted:true,verified:true,deletionId});
 }catch(e){
  console.error("Permanent family member deletion failed",e?.code||e?.message||"Unknown");
  return json({error:e?.code==="PERSON_PERMANENTLY_DELETED"?"איש הקשר כבר סומן למחיקה קבועה":e?.code==="AUDIT_LOG_IMMUTABLE_UPDATE"?"לא ניתן להשלים את ניקוי יומן הביקורת": "לא ניתן למחוק את איש הקשר לחלוטין"},e?.status||503);
 }
}
