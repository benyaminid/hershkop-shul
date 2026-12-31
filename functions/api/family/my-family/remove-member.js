import{json,sameOrigin}from "../../../_lib/admin-auth.js";
import{principal,sessionIdFor,emailFor}from "../../../_family/google_auth.js";
import{writeFamilyBatch}from "../../../_family/d1_writer.js";
import{rebuildEventOccurrences}from "../../../_family/event_generation.js";

export async function onRequest({request,env,waitUntil}){
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(!sameOrigin(request))return json({error:"בקשה לא מורשית"},403);
 const actor=await principal(request,env);
 if(!actor||!["FAMILY_USER","ADMIN"].includes(actor.type)||!actor.familyId)return json({error:"נדרשת התחברות למשפחה"},401);
 if(!env.FAMILY_DB)return json({error:"מאגר המשפחות אינו זמין"},503);
 const email=(await emailFor(request,env)||"").trim().toLowerCase();
 const head=email?await env.FAMILY_DB.prepare("SELECT p.person_id FROM persons p JOIN user_permissions u ON u.person_id=p.person_id AND u.family_id=p.family_id WHERE p.family_id=? AND p.role='HEAD' AND lower(u.google_account_email)=? AND u.approval_status='APPROVED' AND u.is_active=1 AND p.is_active=1 LIMIT 1").bind(actor.familyId,email).first():null;
 if(actor.type!=="ADMIN"&&!head)return json({error:"רק ראש בית האב יכול להסיר בן משפחה"},403);
 let body;try{body=await request.json()}catch{return json({error:"נתונים לא תקינים"},400)}
 if(body?.confirm!=="REMOVE_FAMILY_MEMBER"||typeof body.personId!=="string"||!Number.isInteger(body.personVersion))return json({error:"אישור המחיקה או פרטי הרשומה חסרים"},400);
 try{
  const person=await env.FAMILY_DB.prepare("SELECT person_id,role,version,is_active FROM persons WHERE person_id=? AND family_id=?").bind(body.personId,actor.familyId).first();
  if(!person||Number(person.is_active)!==1)return json({error:"איש הקשר אינו קיים במשפחה"},404);
  if(person.role==="HEAD")return json({error:"לא ניתן להסיר את ראש בית האב"},403);
  if(Number(person.version)!==body.personVersion)return json({error:"פרטי איש הקשר השתנו. רענן את העמוד ונסה שוב."},409);

  const permissions=await env.FAMILY_DB.prepare("SELECT permission_id,version FROM user_permissions WHERE family_id=? AND person_id=? AND (is_active=1 OR approval_status<>'REVOKED' OR google_account_email IS NOT NULL OR contact_email IS NOT NULL)").bind(actor.familyId,body.personId).all();
  const operations=[{table:"persons",action:"UPDATE",payload:{person_id:body.personId,family_id:actor.familyId,expected_version:body.personVersion,is_active:0,publish_birthday:0,first_name:"איש קשר",last_name:"הוסר",nickname:null,phone_number:null}}];
  const result=await writeFamilyBatch({db:env.FAMILY_DB,sessionId:await sessionIdFor(request),input:{batch_id:crypto.randomUUID(),idempotency_key:crypto.randomUUID(),source_sheet:"FAMILY_MEMBER_REMOVAL",change_source:"PERSONAL_AREA",operations}});

  const statements=[];
  for(const p of permissions.results||[]){
   statements.push(env.FAMILY_DB.prepare("UPDATE user_permissions SET contact_email=NULL,google_account_email=NULL,approval_status='REVOKED',can_manage_family=0,is_active=0,version=version+1,updated_at=? WHERE permission_id=? AND version=?").bind(new Date().toISOString(),p.permission_id,p.version));
  }
  statements.push(env.FAMILY_DB.prepare("UPDATE parent_child_links SET is_active=0,version=version+1,updated_at=? WHERE family_id=? AND person_id=? AND is_active=1").bind(new Date().toISOString(),actor.familyId,body.personId));
  statements.push(env.FAMILY_DB.prepare("DELETE FROM person_birth_dates WHERE family_id=? AND person_id=?").bind(actor.familyId,body.personId));
  if(statements.length)await env.FAMILY_DB.batch(statements);
  const remaining=await env.FAMILY_DB.prepare("SELECT COUNT(*) AS n FROM persons WHERE person_id=? AND family_id=? AND is_active=1").bind(body.personId,actor.familyId).first();
  if(Number(remaining?.n)!==0)waitUntil?.(rebuildEventOccurrences(env.FAMILY_DB).catch(e=>console.error("Family member removal event refresh failed",e?.message||"Unknown")));
  return json({ok:true,removed:Number(remaining?.n)===0,batchId:result.batch_id});
 }catch(e){
  console.error("Family member removal failed",e?.code||e?.message||"Unknown");
  return json({error:e?.code==="STALE_VERSION_CONFLICT"?"פרטי איש הקשר השתנו. רענן ונסה שוב.":"לא ניתן להסיר את איש הקשר"},e?.status||503);
 }
}
