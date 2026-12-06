import{json,sameOrigin}from "../../_lib/admin-auth.js";
import{principal,emailFor}from "../../_family/google_auth.js";
export async function onRequest({request,env}){
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(!sameOrigin(request))return json({error:"בקשה לא מורשית"},403);
 if(!await principal(request,env))return json({error:"נדרשת התחברות"},401);
 let body;try{body=await request.json()}catch{return json({error:"נתונים לא תקינים"},400)}
 if(typeof body.personId!=="string"||typeof body.publishBirthday!=="boolean")return json({error:"נתונים לא תקינים"},400);
 const email=await emailFor(request,env);
 try{
  const person=await env.FAMILY_DB.prepare("SELECT p.family_id FROM persons p JOIN user_permissions u ON u.family_id=p.family_id WHERE p.person_id=? AND p.is_active=1 AND lower(u.google_account_email)=lower(?) AND u.approval_status='APPROVED' AND u.is_active=1 AND u.can_manage_family=1 LIMIT 1").bind(body.personId,email).first();
  if(!person)return json({error:"אין הרשאה לאדם זה"},404);
  await env.FAMILY_DB.prepare("UPDATE persons SET publish_birthday=?,version=version+1,updated_at=? WHERE person_id=? AND family_id=?").bind(body.publishBirthday?1:0,new Date().toISOString(),body.personId,person.family_id).run();
  return json({ok:true});
 }catch(error){console.error("Birthday share update failed",error?.message||"Unknown");return json({error:"לא ניתן לעדכן שיתוף"},503)}
}
