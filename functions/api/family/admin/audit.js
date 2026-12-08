import{json}from "../../../_lib/admin-auth.js";
import{principal}from "../../../_family/google_auth.js";
export async function onRequest({request,env}){
 if(request.method!=="GET")return json({error:"Method not allowed"},405);
 const p=await principal(request,env);if(!p)return json({error:"נדרשת התחברות"},401);if(p.type!=="ADMIN")return json({error:"אין הרשאה"},403);
 if(!env.FAMILY_DB)return json({error:"מסד הנתונים אינו זמין"},503);
 const u=new URL(request.url),rawLimit=Number(u.searchParams.get("limit")||50),limit=Number.isFinite(rawLimit)?Math.max(1,Math.min(100,Math.floor(rawLimit))):50,before=u.searchParams.get("before"),beforeId=u.searchParams.get("beforeId");
 try{const cursor=before&&beforeId,sql=`SELECT a.audit_id AS id,a.batch_id AS batchId,a.actor_type AS actorType,a.actor_email AS actorEmail,a.change_source AS source,a.table_name AS tableName,a.record_id AS recordId,a.family_id AS familyId,f.family_name AS familyName,a.person_id AS personId,a.deceased_parent_id AS deceasedParentId,a.field_name AS field,a.old_value AS oldValue,a.new_value AS newValue,a.changed_at_utc AS changedAt FROM audit_log a LEFT JOIN families f ON f.family_id=a.family_id ${cursor?"WHERE (a.changed_at_utc < ? OR (a.changed_at_utc = ? AND a.audit_id < ?))":""} ORDER BY a.changed_at_utc DESC,a.audit_id DESC LIMIT ?`;const r=cursor?await env.FAMILY_DB.prepare(sql).bind(before,before,beforeId,limit).all():await env.FAMILY_DB.prepare(sql).bind(limit).all(),entries=r.results||[],last=entries[entries.length-1];return json({entries,nextBefore:entries.length===limit?last.changedAt:null,nextBeforeId:entries.length===limit?last.id:null})}
 catch(e){console.error("Audit history query failed",e?.message||"Unknown");return json({error:"לא ניתן לטעון היסטוריית שינויים"},503)}
}