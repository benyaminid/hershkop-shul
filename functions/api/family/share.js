import{json,sameOrigin}from "../../_lib/admin-auth.js";
import{principal,emailFor,sessionIdFor}from "../../_family/google_auth.js";
import{rebuildEventOccurrences}from "../../_family/event_generation.js";
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
export async function onRequest(context){
 const {request,env}=context;
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(!sameOrigin(request))return json({error:"בקשה לא מורשית"},403);
 const actor=await principal(request,env);if(!actor)return json({error:"נדרשת התחברות"},401);
 if(actor.type!=="FAMILY_USER")return json({error:"אין הרשאה"},403);
 let body;try{body=await request.json()}catch{return json({error:"נתונים לא תקינים"},400)}
 if(typeof body.personId!=="string"||typeof body.publishBirthday!=="boolean")return json({error:"נתונים לא תקינים"},400);
 const email=await emailFor(request,env),sessionId=await sessionIdFor(request),now=new Date().toISOString();
 try{
  const person=await env.FAMILY_DB.prepare("SELECT p.family_id,p.version,p.publish_birthday FROM persons p JOIN user_permissions u ON u.family_id=p.family_id WHERE p.person_id=? AND p.is_active=1 AND lower(u.google_account_email)=lower(?) AND u.approval_status='APPROVED' AND u.is_active=1 AND u.can_manage_family=1 LIMIT 1").bind(body.personId,email).first();
  if(!person)return json({error:"אין הרשאה לאדם זה"},404);
  const next=body.publishBirthday?1:0;if(Number(person.publish_birthday)===next)return json({ok:true,unchanged:true});
  const batchId=crypto.randomUUID(),idempotencyKey=crypto.randomUUID(),requestHash=hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify({personId:body.personId,publishBirthday:next}))));
  const stmts=[
   env.FAMILY_DB.prepare("INSERT INTO batches(batch_id,idempotency_key,request_hash,source_sheet,change_source,actor_type,actor_user_id,actor_email,status,has_changes,created_at_utc) VALUES(?,?,?,?,?,?,?,?,?,?,?)").bind(batchId,idempotencyKey,requestHash,"PERSONAL_AREA","PERSONAL_AREA","FAMILY_USER",actor.userId,email,"PENDING",1,now),
   env.FAMILY_DB.prepare("INSERT INTO write_guards(guard_id,batch_id,session_id,family_id,table_name,record_id,operation,expected_version,created_at) VALUES(?,?,?,?,?,?,?,?,?)").bind(crypto.randomUUID(),batchId,sessionId,person.family_id,"persons",body.personId,"UPDATE",Number(person.version),now),
   env.FAMILY_DB.prepare("UPDATE persons SET publish_birthday=?,version=version+1,updated_at=? WHERE person_id=? AND family_id=? AND version=?").bind(next,now,body.personId,person.family_id,Number(person.version)),
   env.FAMILY_DB.prepare("INSERT INTO audit_log(audit_id,batch_id,operation_type,actor_type,actor_user_id,actor_email,change_source,table_name,record_id,family_id,person_id,deceased_parent_id,field_name,old_value,new_value,changed_at_utc) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(crypto.randomUUID(),batchId,"UPDATE","FAMILY_USER",actor.userId,email,"PERSONAL_AREA","persons",body.personId,person.family_id,body.personId,null,"publish_birthday",String(person.publish_birthday),String(next),now),
   env.FAMILY_DB.prepare("DELETE FROM write_guards WHERE batch_id=?").bind(batchId),
   env.FAMILY_DB.prepare("UPDATE batches SET status='COMMITTED',completed_at_utc=? WHERE batch_id=?").bind(now,batchId)
  ];
  await env.FAMILY_DB.batch(stmts);
  context.waitUntil?.(rebuildEventOccurrences(env.FAMILY_DB).catch(e=>console.error("Background event refresh failed",e?.status||e?.message||"Unknown")));
  return json({ok:true,auditBatchId:batchId,eventRefresh:"queued"});
 }catch(error){console.error("Birthday share update failed",error?.message||"Unknown");return json({error:"לא ניתן לעדכן שיתוף"},error?.message?.includes("AUTHORIZATION_REVOKED")?403:503)}
}