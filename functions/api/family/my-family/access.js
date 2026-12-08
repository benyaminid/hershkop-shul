import{json,sameOrigin}from "../../../_lib/admin-auth.js";
import{principal,sessionIdFor,emailFor}from "../../../_family/google_auth.js";
import{writeFamilyBatch}from "../../../_family/d1_writer.js";
const EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export async function onRequest({request,env}){
 const actor=await principal(request,env);
 if(!actor||!["FAMILY_USER","ADMIN"].includes(actor.type)||!actor.familyId)return json({error:"נדרשת התחברות למשפחה"},401);
 const family=await env.FAMILY_DB.prepare("SELECT family_id FROM families WHERE family_id=? AND is_active=1 AND match_status='CONFIRMED'").bind(actor.familyId).first();
 if(!family)return json({error:"המשפחה אינה מאושרת"},403);
 const actorEmail=(await emailFor(request,env)||"").trim().toLowerCase();
 const head=actorEmail?await env.FAMILY_DB.prepare("SELECT p.person_id FROM persons p JOIN user_permissions u ON u.person_id=p.person_id AND u.family_id=p.family_id WHERE p.family_id=? AND p.role='HEAD' AND lower(u.google_account_email)=? AND u.approval_status='APPROVED' AND u.is_active=1 AND p.is_active=1 LIMIT 1").bind(actor.familyId,actorEmail).first():null;
 const canManage=actor.type==="ADMIN"||!!head;
 if(request.method==="GET"){
  try{
   const [people,permissions]=await Promise.all([
    env.FAMILY_DB.prepare("SELECT person_id AS personId,role,child_index AS childIndex,first_name AS firstName,last_name AS lastName FROM persons WHERE family_id=? AND is_active=1 ORDER BY CASE role WHEN 'HEAD' THEN 0 WHEN 'SPOUSE' THEN 1 ELSE 2 END,child_index").bind(actor.familyId).all(),
    env.FAMILY_DB.prepare("SELECT permission_id AS permissionId,person_id AS personId,contact_email AS contactEmail,google_account_email AS googleEmail,approval_status AS approvalStatus,can_manage_family AS canManageFamily,is_active AS active,version FROM user_permissions WHERE family_id=? ORDER BY created_at").bind(actor.familyId).all()
   ]);
   const byPerson=new Map();
   for(const x of permissions.results||[]){if(!byPerson.has(x.personId))byPerson.set(x.personId,[]);byPerson.get(x.personId).push(x)}
   return json({canManage,currentEmail:actorEmail,members:(people.results||[]).map(p=>{const rows=byPerson.get(p.personId)||[],u=rows[rows.length-1]||{};return{...p,...u,enabled:u.approvalStatus==="APPROVED"&&Number(u.active)===1&&Number(u.canManageFamily)===1}})});
  }catch(e){console.error("Family access roster failed",e?.message||"Unknown");return json({error:"לא ניתן לטעון את הרשאות המשפחה"},503)}
 }
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(!sameOrigin(request))return json({error:"בקשה לא מורשית"},403);
 if(!canManage)return json({error:"רק ראש בית האב יכול לנהל הרשאות התחברות"},403);
 let b;try{b=await request.json()}catch{return json({error:"נתונים לא תקינים"},400)}
 if(!Array.isArray(b.members)||b.members.length>20)return json({error:"נתוני בני המשפחה אינם תקינים"},400);
 try{
  const people=await env.FAMILY_DB.prepare("SELECT person_id,role FROM persons WHERE family_id=? AND is_active=1").bind(actor.familyId).all();
  const roles=new Map((people.results||[]).map(p=>[p.person_id,p.role]));
  const seen=new Set(),emails=new Set(),operations=[];
  for(const item of b.members){
   if(!item||typeof item.personId!=="string"||typeof item.email!=="string"||typeof item.enabled!=="boolean"||!roles.has(item.personId))return json({error:"פרטי בן משפחה אינם תקינים"},400);
   if(seen.has(item.personId))return json({error:"בן משפחה מופיע יותר מפעם אחת"},400);seen.add(item.personId);
   const role=roles.get(item.personId),fixed=role==="HEAD"||role==="SPOUSE",enabled=fixed||item.enabled,email=item.email.trim().toLowerCase();
   if(email.length>254||(email&&!EMAIL.test(email)))return json({error:"כתובת האימייל אינה תקינה"},400);
   if(fixed&&!email)return json({error:"יש להזין כתובת אימייל לראש בית האב ולבת זוגו"},400);
   if(enabled&&(!email||!EMAIL.test(email)))return json({error:"יש להזין כתובת אימייל תקינה לפני הפעלת ההרשאה"},400);
   if(enabled){if(emails.has(email))return json({error:"אותה כתובת אימייל הוזנה ליותר מבן משפחה אחד"},409);emails.add(email)}
   const rows=await env.FAMILY_DB.prepare("SELECT permission_id,contact_email,google_account_email,approval_status,can_manage_family,is_active,version FROM user_permissions WHERE family_id=? AND person_id=? ORDER BY created_at DESC").bind(actor.familyId,item.personId).all();
   if((rows.results||[]).length>1)return json({error:"קיימות כמה רשומות הרשאה לאותו אדם. יש לפנות למנהל האתר."},409);
   const current=rows.results?.[0]||null;
   if(current){if(item.permissionId!==current.permission_id||Number(item.permissionVersion)!==Number(current.version))return json({error:"נתוני ההרשאה השתנו. רענן ונסה שוב."},409)}
   else if(item.permissionId||item.permissionVersion!==null)return json({error:"נתוני ההרשאה השתנו. רענן ונסה שוב."},409);
   if(enabled){
    const duplicate=await env.FAMILY_DB.prepare("SELECT permission_id FROM user_permissions WHERE lower(google_account_email)=lower(?) AND approval_status='APPROVED' AND is_active=1 AND permission_id<>? LIMIT 1").bind(email,current?.permission_id||"").first();
    if(duplicate)return json({error:"כתובת האימייל כבר משויכת לבן משפחה אחר"},409);
    const admin=await env.FAMILY_DB.prepare("SELECT admin_id FROM admin_users WHERE lower(google_account_email)=lower(?) AND is_active=1 LIMIT 1").bind(email).first();
    if(admin&&role!=="HEAD")return json({error:"כתובת מנהל יכולה לשמש גם כראש בית אב, אך לא כחשבון של בן משפחה אחר"},409);
   }
   const desired={contact_email:email||null,google_account_email:enabled?email:null,approval_status:enabled?"APPROVED":email?"PENDING_ADMIN":"REVOKED",can_manage_family:enabled?1:0,is_active:enabled?1:0};
   if(current){
    const changed=Object.keys(desired).some(k=>(current[k]??null)!==(desired[k]??null));
    if(changed)operations.push({table:"user_permissions",action:"UPDATE",payload:{permission_id:current.permission_id,family_id:actor.familyId,expected_version:Number(current.version),...desired}});
   }else if(email){
    operations.push({table:"user_permissions",action:"INSERT",payload:{permission_id:crypto.randomUUID(),family_id:actor.familyId,person_id:item.personId,...desired}});
   }
  }
  if(!operations.length)return json({ok:true,unchanged:true});
  const result=await writeFamilyBatch({db:env.FAMILY_DB,sessionId:await sessionIdFor(request),input:{batch_id:crypto.randomUUID(),idempotency_key:crypto.randomUUID(),source_sheet:"FAMILY_ACCESS",change_source:"PERSONAL_AREA",operations}});
  return json({ok:true,batchId:result.batch_id,changedFields:result.changed_fields});
 }catch(e){console.error("Family self-service access update failed",e?.code||e?.message||"Unknown");return json({error:e?.code==="STALE_VERSION_CONFLICT"?"המידע השתנה. רענן ונסה שוב.":"לא ניתן לשמור את הרשאות המשפחה"},e?.status||503)}
}