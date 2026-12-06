import{json}from "../../../_lib/admin-auth.js";
import{principal}from "../../../_family/google_auth.js";
export async function onRequest({request,env}){
 if(request.method!=="GET")return json({error:"Method not allowed"},405);
 const p=await principal(request,env);if(!p)return json({error:"נדרשת התחברות"},401);if(p.type!=="ADMIN")return json({error:"אין הרשאה"},403);
 if(!env.FAMILY_DB)return json({error:"מסד הנתונים אינו זמין"},503);
 try{const r=await env.FAMILY_DB.prepare("SELECT review_id AS id,event_key AS eventKey,family_id AS familyId,family_name AS familyName,event_type AS eventType,subject_role AS subjectRole,subject_name AS subjectName,source_date AS sourceDate,reason,generated_at AS generatedAt FROM event_calculation_reviews ORDER BY family_name,subject_name LIMIT 500").all();return json({reviews:r.results||[]})}
 catch(e){console.error("Event review query failed",e?.message||"Unknown");return json({error:"לא ניתן לטעון אירועים לבדיקה"},503)}
}