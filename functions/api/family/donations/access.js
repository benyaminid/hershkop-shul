import{json}from "../../../_lib/admin-auth.js";
import{principal,emailFor}from "../../../_family/google_auth.js";
export async function onRequest({request,env}){
 if(request.method!=="GET")return json({error:"Method not allowed"},405);
 try{
  const p=await principal(request,env);if(!p||!["FAMILY_USER","ADMIN"].includes(p.type))return json({canView:false},200);
  const email=await emailFor(request,env);if(!email)return json({canView:false},200);
  const head=await env.FAMILY_DB.prepare(`SELECT u.family_id AS familyId,p.person_id AS personId FROM user_permissions u JOIN persons p ON p.person_id=u.person_id AND p.family_id=u.family_id JOIN families f ON f.family_id=u.family_id WHERE lower(u.google_account_email)=lower(?) AND u.approval_status='APPROVED' AND u.is_active=1 AND u.can_manage_family=1 AND p.role='HEAD' AND p.is_active=1 AND f.is_active=1 AND f.match_status='CONFIRMED' LIMIT 1`).bind(email).first();
  return json({canView:!!head&&(!p.familyId||p.familyId===head.familyId)});
 }catch(e){return json({canView:false},200)}
}