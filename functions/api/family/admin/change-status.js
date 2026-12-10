import{json}from "../../../_lib/admin-auth.js";
import{principal}from "../../../_family/google_auth.js";
export async function onRequest({request,env}){
 if(request.method!=="GET")return json({error:"Method not allowed"},405);
 const p=await principal(request,env);if(!p)return json({error:"נדרשת התחברות"},401);if(p.type!=="ADMIN")return json({error:"אין הרשאה"},403);
 if(!env.FAMILY_DB)return json({error:"מסד הנתונים אינו זמין"},503);
 try{
  const row=await env.FAMILY_DB.prepare("SELECT MAX(changed_at_utc) AS lastChangeAt FROM audit_log WHERE table_name IN ('families','persons','person_birth_dates')").first();
  return json({lastChangeAt:row?.lastChangeAt||null});
 }catch(e){console.error("Family change status failed",e?.message||"Unknown");return json({error:"לא ניתן לבדוק אם נתוני המשפחות השתנו"},503)}
}
