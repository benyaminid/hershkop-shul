import{json,sameOrigin}from "../../../_lib/admin-auth.js";
import{principal,sessionIdFor}from "../../../_family/google_auth.js";
import{writeFamilyBatch}from "../../../_family/d1_writer.js";
export async function onRequest({request,env}){
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(!sameOrigin(request))return json({error:"בקשה לא מורשית"},403);
 const actor=await principal(request,env);if(!actor)return json({error:"נדרשת התחברות"},401);if(actor.type!=="ADMIN")return json({error:"אין הרשאה"},403);
 let b;try{b=await request.json()}catch{return json({error:"נתונים לא תקינים"},400)}
 if(typeof b.familyId!=="string"||!Array.isArray(b.permissions))return json({error:"נתונים לא תקינים"},400);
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
  if(b.permissions.length>20)return json({error:"ניתן לעדכן עד 20 הרשאות בפעולה אחת"},400);
  for(const item of b.permissions){
   if(!item||typeof item.id!=="string"||!Number.isInteger(item.version)||!["APPROVE","REVOKE"].includes(item.decision))return json({error:"נתוני הרשאה לא תקינים"},400);
   const current=await env.FAMILY_DB.prepare("SELECT permission_id,family_id,version,google_account_email FROM user_permissions WHERE permission_id=? AND family_id=?").bind(item.id,b.familyId).first();
   if(!current)return json({error:"הרשאה לא נמצאה"},404);
   if(Number(current.version)!==item.version)return json({error:"הרשאה השתנתה. רענן ונסה שוב."},409);
   if(item.decision==="APPROVE"&&family.match_status!=="CONFIRMED")return json({error:"יש לאשר תחילה את המשפחה"},409);
   if(item.decision==="APPROVE"&&!current.google_account_email)return json({error:"לא הוגדרה כתובת חשבון Google להרשאה זו"},400);
   operations.push({table:"user_permissions",action:"UPDATE",payload:{permission_id:item.id,family_id:b.familyId,expected_version:item.version,approval_status:item.decision==="APPROVE"?"APPROVED":"REVOKED",is_active:item.decision==="APPROVE"?1:0,can_manage_family:item.decision==="APPROVE"&&item.canManageFamily===true?1:0}});
  }
  if(!operations.length)return json({ok:true,unchanged:true});
  const result=await writeFamilyBatch({db:env.FAMILY_DB,sessionId:await sessionIdFor(request),input:{batch_id:crypto.randomUUID(),idempotency_key:crypto.randomUUID(),source_sheet:"ADMIN_REVIEW",change_source:"ADMIN_REVIEW",operations}});
  return json({ok:true,batchId:result.batch_id,changes:result.changes});
 }catch(e){console.error("Family review update failed",e?.code||e?.message||"Unknown");return json({error:e?.code==="STALE_VERSION_CONFLICT"?"המידע השתנה. רענן ונסה שוב.":"לא ניתן לשמור את אישור המשפחה"},e?.status||503)}
}