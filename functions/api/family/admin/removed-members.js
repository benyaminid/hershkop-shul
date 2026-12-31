import{json}from "../../../_lib/admin-auth.js";
import{principal}from "../../../_family/google_auth.js";

export async function onRequest({request,env}){
 if(request.method!=="GET")return json({error:"Method not allowed"},405);
 const actor=await principal(request,env);
 if(!actor)return json({error:"נדרשת התחברות"},401);
 if(actor.type!=="ADMIN")return json({error:"אין הרשאה"},403);
 if(!env.FAMILY_DB)return json({error:"מסד הנתונים אינו זמין"},503);
 try{
  const rows=await env.FAMILY_DB.prepare("SELECT p.person_id AS id,p.family_id AS familyId,p.role,p.child_index AS childIndex,p.first_name AS firstName,p.last_name AS lastName,p.nickname,p.phone_number AS phoneNumber,p.version,p.updated_at AS removedAt,f.family_name AS familyName,f.is_active AS familyActive FROM persons p LEFT JOIN families f ON f.family_id=p.family_id WHERE p.is_active=0 AND f.is_active=1 ORDER BY f.family_name,CASE p.role WHEN 'HEAD' THEN 0 WHEN 'SPOUSE' THEN 1 ELSE 2 END,p.child_index,p.first_name,p.last_name").all();
  return json({people:rows.results||[]});
 }catch(e){
  console.error("Admin removed family members lookup failed",e?.message||"Unknown");
  return json({error:"לא ניתן לטעון אנשי קשר שהוסרו"},503);
 }
}
