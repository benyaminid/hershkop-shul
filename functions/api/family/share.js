import{json,sameOrigin}from "../../_lib/admin-auth.js";
import{principal,emailFor,sessionIdFor}from "../../_family/google_auth.js";
import{writeFamilyBatch}from "../../_family/d1_writer.js";
export async function onRequest({request,env}){
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(!sameOrigin(request))return json({error:"בקשה לא מורשית"},403);
 if(!await principal(request,env))return json({error:"נדרשת התחברות"},401);
 let body;try{body=await request.json()}catch{return json({error:"נתונים לא תקינים"},400)}
 if(typeof body.personId!=="string"||typeof body.publishBirthday!=="boolean")return json({error:"נתונים לא תקינים"},400);
 const email=await emailFor(request,env),sessionId=await sessionIdFor(request);
 try{
  const person=await env.FAMILY_DB.prepare("SELECT p.family_id,p.version FROM persons p JOIN user_permissions u ON u.family_id=p.family_id WHERE p.person_id=? AND p.is_active=1 AND lower(u.google_account_email)=lower(?) AND u.approval_status='APPROVED' AND u.is_active=1 AND u.can_manage_family=1 LIMIT 1").bind(body.personId,email).first();
  if(!person)return json({error:"אין הרשאה לאדם זה"},404);
  const result=await writeFamilyBatch({db:env.FAMILY_DB,sessionId,input:{batch_id:crypto.randomUUID(),idempotency_key:crypto.randomUUID(),source_sheet:"PERSONAL_AREA",change_source:"PERSONAL_AREA",operations:[{table:"persons",action:"UPDATE",payload:{person_id:body.personId,family_id:person.family_id,expected_version:Number(person.version),publish_birthday:body.publishBirthday?1:0}}]}});
  return json({ok:true,auditBatchId:result.batch_id});
 }catch(error){console.error("Birthday share update failed",error?.code||error?.message||"Unknown");return json({error:error?.code==="STALE_VERSION_CONFLICT"?"המידע השתנה. רענן ונסה שוב":"לא ניתן לעדכן שיתוף"},error?.status||503)}
}