import{json,sameOrigin}from "../../../_lib/admin-auth.js";
import{principal,sessionIdFor}from "../../../_family/google_auth.js";
import{writeFamilyBatch}from "../../../_family/d1_writer.js";
const EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export async function onRequest({request,env}){
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(!sameOrigin(request))return json({error:"בקשה לא מורשית"},403);
 const actor=await principal(request,env);if(!actor)return json({error:"נדרשת התחברות"},401);if(actor.type!=="ADMIN")return json({error:"אין הרשאה"},403);
 let b;try{b=await request.json()}catch{return json({error:"נתונים לא תקינים"},400)}
 if(typeof b.familyId!=="string"||!Array.isArray(b.members)||b.members.length>20)return json({error:"נתוני המשפחה אינם תקינים"},400);
 try{
  const family=await env.FAMILY_DB.prepare("SELECT family_id,match_status,is_active FROM families WHERE family_id=?").bind(b.familyId).first();
  if(!family||Number(family.is_active)!==1)return json({error:"המשפחה אינה פעילה"},404);
  const seen=new Set(),emailSeen=new Set(),operations=[];
  for(const item of b.members){
   if(!item||typeof item.personId!=="string"||typeof item.enabled!=="boolean"||typeof item.email!=="string"||item.email.length>254||typeof(item.contactEmail??"")!=="string"||(item.contactEmail??"").length>254)return json({error:"פרטי בן משפחה אינם תקינים"},400);
   if(seen.has(item.personId))return json({error:"בן משפחה מופיע יותר מפעם אחת"},400);seen.add(item.personId);
   const person=await env.FAMILY_DB.prepare("SELECT person_id,role FROM persons WHERE person_id=? AND family_id=? AND is_active=1").bind(item.personId,b.familyId).first();
   if(!person)return json({error:"בן המשפחה לא נמצא במשפחה זו"},404);
   const email=item.email.trim().toLowerCase(),contactEmail=(item.contactEmail??"").trim().toLowerCase();
   if((email&&!EMAIL.test(email))||(contactEmail&&!EMAIL.test(contactEmail)))return json({error:"כתובת האימייל אינה תקינה"},400);
   const enabled=item.enabled&&Boolean(email);
   if(enabled&&family.match_status!=="CONFIRMED")return json({error:"יש לאשר את המשפחה לפני מתן הרשאת התחברות"},400);
   if(enabled){if(emailSeen.has(email))return json({error:"אותה כתובת אימייל הוזנה ליותר מבן משפחה אחד"},409);emailSeen.add(email)}
   const rows=await env.FAMILY_DB.prepare("SELECT permission_id,contact_email,google_account_email,approval_status,can_manage_family,is_active,version FROM user_permissions WHERE family_id=? AND person_id=? ORDER BY created_at DESC").bind(b.familyId,item.personId).all();
   if((rows.results||[]).length>1)return json({error:"קיימות כמה רשומות הרשאה לאותו אדם. יש לטפל בכפילויות לפני שמירה."},409);
   const current=rows.results?.[0]||null;
   if(current){if(item.permissionId!==current.permission_id||Number(item.permissionVersion)!==Number(current.version))return json({error:"נתוני ההרשאה השתנו. רענן ונסה שוב."},409)}
   else if(item.permissionId||item.permissionVersion!==null)return json({error:"נתוני ההרשאה השתנו. רענן ונסה שוב."},409);
   if(enabled){
    const duplicate=await env.FAMILY_DB.prepare("SELECT permission_id FROM user_permissions WHERE lower(google_account_email)=lower(?) AND approval_status='APPROVED' AND is_active=1 AND permission_id<>? LIMIT 1").bind(email,current?.permission_id||"").first();
    if(duplicate)return json({error:"כתובת האימייל כבר משויכת לבן משפחה אחר"},409);
    const admin=await env.FAMILY_DB.prepare("SELECT admin_id FROM admin_users WHERE lower(google_account_email)=lower(?) AND is_active=1 LIMIT 1").bind(email).first();
    if(admin)return json({error:"כתובת זו משויכת לחשבון מנהל ואינה יכולה לשמש כחשבון משפחה"},409);
   }
   const desired={contact_email:contactEmail||null,google_account_email:enabled?email:null,approval_status:enabled?"APPROVED":contactEmail?"PENDING_ADMIN":"REVOKED",can_manage_family:enabled?1:0,is_active:enabled?1:0};
   if(current){
    const changed=Object.keys(desired).some(k=>(current[k]??null)!==(desired[k]??null));
    if(changed)operations.push({table:"user_permissions",action:"UPDATE",payload:{permission_id:current.permission_id,family_id:b.familyId,expected_version:Number(current.version),...desired}});
   }else if(email||contactEmail){
    operations.push({table:"user_permissions",action:"INSERT",payload:{permission_id:crypto.randomUUID(),family_id:b.familyId,person_id:item.personId,...desired}});
   }
  }
  if(!operations.length)return json({ok:true,unchanged:true});
  const result=await writeFamilyBatch({db:env.FAMILY_DB,sessionId:await sessionIdFor(request),input:{batch_id:crypto.randomUUID(),idempotency_key:crypto.randomUUID(),source_sheet:"FAMILY_ACCESS",change_source:"ADMIN",operations}});
  return json({ok:true,batchId:result.batch_id,changedFields:result.changed_fields});
 }catch(e){
  console.error("Family access update failed",e?.code||e?.message||"Unknown");
  const status=e?.status||503;
  return json({error:e?.code==="STALE_VERSION_CONFLICT"?"המידע השתנה. רענן ונסה שוב.":e?.code==="AUTHORIZATION_REVOKED"?"ההרשאה בוטלה. התחבר מחדש.":"לא ניתן לשמור את פרטי ההתחברות"},status);
 }
}