import{json,sameOrigin}from "../../../_lib/admin-auth.js";
import{principal,emailFor}from "../../../_family/google_auth.js";

export async function onRequest({request,env}){
 if(request.method!=="GET")return json({error:"Method not allowed"},405);
 if(!sameOrigin(request))return json({error:"בקשה לא מורשית"},403);
 const actor=await principal(request,env);
 if(!actor||!["FAMILY_USER","ADMIN"].includes(actor.type)||!actor.familyId)return json({error:"נדרשת התחברות למשפחה"},401);
 if(!env.FAMILY_DB)return json({error:"מאגר המשפחות אינו זמין"},503);
 if(actor.type!=="ADMIN"){
  const email=String(await emailFor(request,env)||"").trim().toLowerCase();
  const manager=email?await env.FAMILY_DB.prepare("SELECT permission_id FROM user_permissions WHERE family_id=? AND lower(google_account_email)=? AND approval_status='APPROVED' AND is_active=1 AND can_manage_family=1 LIMIT 1").bind(actor.familyId,email).first():null;
  if(!manager)return json({error:"נדרשת הרשאת מנהל משפחה"},403);
 }
 try{
  const rows=await env.FAMILY_DB.prepare("SELECT person_id AS id,first_name AS firstName,last_name AS lastName,role,version FROM persons WHERE family_id=? AND is_active=0 AND role<>'HEAD' ORDER BY CASE role WHEN 'SPOUSE' THEN 0 ELSE 1 END,child_index,first_name,last_name").bind(actor.familyId).all();
  return json({people:rows.results||[]});
 }catch(e){
  console.error("Removed family members lookup failed",e?.message||"Unknown");
  return json({error:"לא ניתן לטעון אנשי קשר שהוסרו"},503);
 }
}
