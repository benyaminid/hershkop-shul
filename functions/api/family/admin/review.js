import{json,sameOrigin}from "../../../_lib/admin-auth.js";
import{principal,sessionIdFor}from "../../../_family/google_auth.js";
import{writeFamilyBatch}from "../../../_family/d1_writer.js";
export async function onRequest({request,env}){
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(!sameOrigin(request))return json({error:"בקשה לא מורשית"},403);
 const actor=await principal(request,env);if(!actor)return json({error:"נדרשת התחברות"},401);if(actor.type!=="ADMIN")return json({error:"אין הרשאה"},403);
 let b;try{b=await request.json()}catch{return json({error:"נתונים לא תקינים"},400)}
 if(typeof b.familyId!=="string"||!Array.isArray(b.permissions))return json({error:"נתונים לא תקינים"},400);
 const peopleUpdates=Array.isArray(b.people)?b.people:[];
 try{
  const family=await env.FAMILY_DB.prepare("SELECT family_id,version,match_status FROM families WHERE family_id=?").bind(b.familyId).first();
  if(!family)return json({error:"המשפחה לא נמצאה"},404);
  const operations=[];
  if(b.confirmFamily===true&&family.match_status!=="CONFIRMED"){
   if(!Number.isInteger(b.familyVersion)||b.familyVersion!==Number(family.version))return json({error:"נתוני המשפחה השתנו. רענן ונסה שוב."},409);
   operations.push({table:"families",action:"UPDATE",payload:{family_id:family.family_id,expected_version:Number(family.version),match_status:"CONFIRMED",is_active:1}});
  }
  if(b.confirmFamily===true){
   const mappings=await env.FAMILY_DB.prepare("SELECT mapping_id,version FROM source_mappings WHERE family_id=? AND (mapping_approval_status!='APPROVED' OR match_status!='CONFIRMED')").bind(b.familyId).all();
   for(const m of mappings.results||[])operations.push({table:"source_mappings",action:"UPDATE",payload:{mapping_id:m.mapping_id,family_id:b.familyId,expected_version:Number(m.version),mapping_approval_status:"APPROVED",match_status:"CONFIRMED"}});
  }
  if(b.permissions.length>20||peopleUpdates.length>20)return json({error:"ניתן לעדכן עד 20 רשומות בכל פעולה"},400);
  for(const item of peopleUpdates){
   if(!item||typeof item.id!=="string"||!Number.isInteger(item.version)||!["COHEN","LEVI","ISRAEL","UNKNOWN"].includes(item.tribalStatus))return json({error:"מעמד לא תקין"},400);
   const person=await env.FAMILY_DB.prepare("SELECT person_id,family_id,version,gender,tribal_status FROM persons WHERE person_id=? AND family_id=? AND is_active=1").bind(item.id,b.familyId).first();
   if(!person)return json({error:"בן המשפחה לא נמצא"},404);
   if(person.gender!=="M")return json({error:"ניתן לעדכן מעמד רק לגבר"},400);
   if(Number(person.version)!==item.version)return json({error:"פרטי בן המשפחה השתנו. רענן ונסה שוב."},409);
   if(person.tribal_status!==item.tribalStatus)operations.push({table:"persons",action:"UPDATE",payload:{person_id:item.id,family_id:b.familyId,expected_version:item.version,tribal_status:item.tribalStatus}});
  }
  for(const item of b.permissions){
   if(!item||typeof item.id!=="string"||!Number.isInteger(item.version)||(item.decision&&!["APPROVE","REVOKE"].includes(item.decision)))return json({error:"נתוני הרשאה לא תקינים"},400);
   const current=await env.FAMILY_DB.prepare("SELECT u.permission_id,u.family_id,u.person_id,p.role,u.version,u.google_account_email,u.contact_email,u.approval_status,u.is_active,u.can_manage_family FROM user_permissions u LEFT JOIN persons p ON p.person_id=u.person_id WHERE u.permission_id=? AND u.family_id=?").bind(item.id,b.familyId).first();
   if(!current)return json({error:"הרשאה לא נמצאה"},404);
   const fixedManager=current.role==="HEAD"||current.role==="SPOUSE";
   if(Number(current.version)!==item.version)return json({error:"הרשאה השתנתה. רענן ונסה שוב."},409);
   const nextGoogle=item.googleAccountEmail===undefined?current.google_account_email:(String(item.googleAccountEmail||"").trim().toLowerCase()||null);
   const nextContact=item.contactEmail===undefined?current.contact_email:(String(item.contactEmail||"").trim().toLowerCase()||null);
   if(nextGoogle&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextGoogle))return json({error:"כתובת חשבון Google אינה תקינה"},400);
   if(nextContact&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextContact))return json({error:"כתובת דוא״ל קשר אינה תקינה"},400);
   if(item.decision==="APPROVE"&&family.match_status!=="CONFIRMED")return json({error:"יש לאשר תחילה את המשפחה"},409);
   if(item.decision==="APPROVE"&&!nextGoogle)return json({error:"יש להזין כתובת חשבון Google לפני אישור"},400);
   const payload={permission_id:item.id,family_id:b.familyId,expected_version:item.version};
   if(nextGoogle!==current.google_account_email)payload.google_account_email=nextGoogle;
   if(nextContact!==current.contact_email)payload.contact_email=nextContact;
   if(item.decision==="APPROVE"){payload.approval_status="APPROVED";payload.is_active=1;payload.can_manage_family=fixedManager||item.canManageFamily===true?1:0}
   if(item.decision==="REVOKE"){if(fixedManager)return json({error:"לא ניתן לבטל הרשאת התחברות וניהול לראש בית אב או לבן/בת זוג"},403);payload.approval_status="REVOKED";payload.is_active=0;payload.can_manage_family=0}
   if(!item.decision&&typeof item.canManageFamily==="boolean"&&Number(current.can_manage_family)!==(item.canManageFamily?1:0)){
    if(fixedManager&&!item.canManageFamily)return json({error:"ראש בית אב ובן/בת זוג נשארים מורשי ניהול"},403);
    if(item.canManageFamily&&(current.approval_status!=="APPROVED"||Number(current.is_active)!==1||family.match_status!=="CONFIRMED"))return json({error:"אפשר להעניק ניהול רק להרשאת משפחה פעילה ומאושרת"},409);
    payload.can_manage_family=item.canManageFamily?1:0;
   }
   if(Object.keys(payload).length>3)operations.push({table:"user_permissions",action:"UPDATE",payload});
  }
  if(!operations.length)return json({ok:true,unchanged:true});
  const result=await writeFamilyBatch({db:env.FAMILY_DB,sessionId:await sessionIdFor(request),input:{batch_id:crypto.randomUUID(),idempotency_key:crypto.randomUUID(),source_sheet:"ADMIN_REVIEW",change_source:"ADMIN_REVIEW",operations}});
  return json({ok:true,batchId:result.batch_id,changes:result.changes});
 }catch(e){console.error("Family review update failed",e?.code||e?.message||"Unknown");return json({error:e?.code==="STALE_VERSION_CONFLICT"?"המידע השתנה. רענן ונסה שוב.":"לא ניתן לשמור את אישור המשפחה"},e?.status||503)}
}