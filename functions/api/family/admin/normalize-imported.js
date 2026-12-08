import{json,sameOrigin}from "../../../_lib/admin-auth.js";
import{principal,sessionIdFor}from "../../../_family/google_auth.js";
import{writeFamilyBatch}from "../../../_family/d1_writer.js";
import{rebuildEventOccurrences}from "../../../_family/event_generation.js";
const SOURCE="תגובות לטופס 1";
export async function onRequest({request,env}){
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(!sameOrigin(request))return json({error:"בקשה לא מורשית"},403);
 const actor=await principal(request,env);
 if(!actor)return json({error:"נדרשת התחברות"},401);
 if(actor.type!=="ADMIN")return json({error:"אין הרשאה"},403);
 try{
  const [families,mappings,permissions]=await Promise.all([
   env.FAMILY_DB.prepare("SELECT family_id,version,match_status FROM families WHERE family_id IN (SELECT DISTINCT family_id FROM source_mappings WHERE source_sheet=?)").bind(SOURCE).all(),
   env.FAMILY_DB.prepare("SELECT mapping_id,family_id,version,mapping_approval_status,match_status FROM source_mappings WHERE source_sheet=?").bind(SOURCE).all(),
   env.FAMILY_DB.prepare("SELECT u.permission_id,u.family_id,u.version,u.approval_status,u.is_active,u.can_manage_family,p.role FROM user_permissions u LEFT JOIN persons p ON p.person_id=u.person_id WHERE u.family_id IN (SELECT DISTINCT family_id FROM source_mappings WHERE source_sheet=?)").bind(SOURCE).all()
  ]);
  const operations=[];
  for(const x of families.results||[])if(x.match_status!=="CONFIRMED")operations.push({table:"families",action:"UPDATE",payload:{family_id:x.family_id,expected_version:Number(x.version),match_status:"CONFIRMED",is_active:1}});
  for(const x of mappings.results||[])if(x.mapping_approval_status!=="APPROVED"||x.match_status!=="CONFIRMED")operations.push({table:"source_mappings",action:"UPDATE",payload:{mapping_id:x.mapping_id,family_id:x.family_id,expected_version:Number(x.version),mapping_approval_status:"APPROVED",match_status:"CONFIRMED"}});
  for(const x of permissions.results||[]){const manager=x.role==="HEAD"||x.role==="SPOUSE",canManage=manager?1:0;if(x.approval_status!=="APPROVED"||Number(x.is_active)!==1||Number(x.can_manage_family)!==canManage)operations.push({table:"user_permissions",action:"UPDATE",payload:{permission_id:x.permission_id,family_id:x.family_id,expected_version:Number(x.version),approval_status:"APPROVED",is_active:1,can_manage_family:canManage}});}
  const sid=await sessionIdFor(request);let changed=0;
  for(let i=0;i<operations.length;i+=100){const result=await writeFamilyBatch({db:env.FAMILY_DB,sessionId:sid,input:{batch_id:crypto.randomUUID(),idempotency_key:crypto.randomUUID(),source_sheet:"IMPORT_DEFAULTS",change_source:"ADMIN",operations:operations.slice(i,i+100)}});changed+=Number(result.changes||0)}
  let eventGeneration=null,eventGenerationError=null;
  const latestRun=await env.FAMILY_DB.prepare("SELECT status FROM event_generation_runs ORDER BY started_at DESC LIMIT 1").first();
  if((families.results||[]).length&&(operations.length>0||latestRun?.status!=="COMPLETED")){try{eventGeneration=await rebuildEventOccurrences(env.FAMILY_DB)}catch(e){eventGenerationError="EVENT_GENERATION_FAILED";console.error("Imported family event rebuild failed",e?.message||"Unknown")}}
  return json({ok:true,families:(families.results||[]).length,mappings:(mappings.results||[]).length,permissions:(permissions.results||[]).length,changes:changed,eventGeneration,eventGenerationError});
 }catch(e){console.error("Imported family normalization failed",e?.code||e?.message||"Unknown");return json({error:"לא ניתן לעדכן את נתוני הייבוא",code:e?.code||"NORMALIZATION_FAILED"},e?.status||503)}
}