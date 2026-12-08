import{json,sameOrigin}from "../../../_lib/admin-auth.js";
import{principal,emailFor}from "../../../_family/google_auth.js";
export async function onRequest({request,env}){
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(!sameOrigin(request))return json({error:"בקשה לא מורשית"},403);
 const actor=await principal(request,env);if(!actor)return json({error:"נדרשת התחברות"},401);if(actor.type!=="ADMIN")return json({error:"אין הרשאה"},403);
 let body;try{body=await request.json()}catch{return json({error:"נתונים לא תקינים"},400)}
 const familyId=String(body.familyId||"").trim();if(!familyId||familyId.length>128)return json({error:"מזהה המשפחה אינו תקין"},400);
 const db=env.FAMILY_DB;if(!db)return json({error:"מסד הנתונים אינו זמין"},503);
 const now=new Date().toISOString(),batchId=crypto.randomUUID(),idempotencyKey=crypto.randomUUID(),auditId=crypto.randomUUID();
 try{
  const family=await db.prepare("SELECT family_id,family_name,is_active,version FROM families WHERE family_id=?").bind(familyId).first();
  if(!family||Number(family.is_active)!==1)return json({error:"המשפחה אינה קיימת או שכבר הוסרה"},404);
  const actorEmail=await emailFor(request,env);
  const statements=[
   db.prepare("INSERT INTO batches(batch_id,idempotency_key,request_hash,source_sheet,change_source,actor_type,actor_user_id,actor_email,status,has_changes,created_at_utc,completed_at_utc) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").bind(batchId,idempotencyKey,"FAMILY_DELETE:"+familyId,"FAMILY_ADMIN_DELETE","ADMIN","ADMIN",actor.userId,actorEmail,"COMMITTED",1,now,now),
   db.prepare("UPDATE families SET is_active=0,version=version+1,updated_at=? WHERE family_id=? AND is_active=1 AND version=?").bind(now,familyId,Number(family.version)),
   db.prepare("UPDATE persons SET is_active=0,version=version+1,updated_at=? WHERE family_id=? AND is_active=1").bind(now,familyId),
   db.prepare("UPDATE user_permissions SET is_active=0,can_manage_family=0,approval_status='REVOKED',version=version+1,updated_at=? WHERE family_id=? AND is_active=1").bind(now,familyId),
   db.prepare("UPDATE parent_child_links SET is_active=0,version=version+1,updated_at=? WHERE family_id=? AND is_active=1").bind(now,familyId),
   db.prepare("UPDATE auth_sessions SET revoked_at=? WHERE family_id=? AND revoked_at IS NULL").bind(now,familyId),
   db.prepare("INSERT INTO audit_log(audit_id,batch_id,operation_type,actor_type,actor_user_id,actor_email,change_source,table_name,record_id,family_id,field_name,old_value,new_value,changed_at_utc) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(auditId,batchId,"UPDATE","ADMIN",actor.userId,actorEmail,"ADMIN","families",familyId,familyId,"is_active","1","0",now)
  ];
  await db.batch(statements);
  return json({ok:true,familyId,familyName:family.family_name,removed:true});
 }catch(e){console.error("Family removal failed",e?.message||"Unknown");return json({error:"לא ניתן למחוק את המשפחה. רענן את הרשימה ונסה שוב."},503)}
}