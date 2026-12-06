import{json}from "../../_lib/admin-auth.js";
import{principal,emailFor}from "../../_family/google_auth.js";
export async function onRequest({request,env}){
 if(request.method!=="GET")return json({error:"Method not allowed"},405);
 const p=await principal(request,env);if(!p)return json({error:"נדרשת התחברות"},401);if(p.type!=="FAMILY_USER"||!p.familyId)return json({error:"אין הרשאה"},403);
 const email=await emailFor(request,env);
 try{
  const permission=await env.FAMILY_DB.prepare("SELECT permission_id FROM user_permissions WHERE family_id=? AND lower(google_account_email)=lower(?) AND approval_status='APPROVED' AND is_active=1 AND can_manage_family=1").bind(p.familyId,email).first();
  if(!permission)return json({error:"אין הרשאה לניהול המשפחה"},403);
  const family=await env.FAMILY_DB.prepare("SELECT family_id AS id,family_name AS name FROM families WHERE family_id=? AND is_active=1 AND match_status='CONFIRMED'").bind(p.familyId).first();
  if(!family)return json({error:"המשפחה אינה מאושרת"},403);
  const rows=await env.FAMILY_DB.prepare(`SELECT p.person_id AS id,p.role,p.child_index AS childIndex,p.first_name AS firstName,p.last_name AS lastName,p.nickname,p.gender,p.version AS personVersion,b.birth_gregorian_date AS gregorianDate,b.birth_hebrew_day AS hebrewDay,b.birth_hebrew_month AS hebrewMonth,b.birth_hebrew_year AS hebrewYear,b.born_after_sunset AS afterSunset,b.date_status AS dateStatus,b.version AS birthVersion FROM persons p LEFT JOIN person_birth_dates b ON b.person_id=p.person_id AND b.family_id=p.family_id WHERE p.family_id=? AND p.is_active=1 ORDER BY CASE p.role WHEN 'HEAD' THEN 0 WHEN 'SPOUSE' THEN 1 ELSE 2 END,p.child_index`).bind(p.familyId).all();
  return json({family,people:rows.results||[]});
 }catch(e){console.error("Family profile query failed",e?.message||"Unknown");return json({error:"לא ניתן לטעון את פרטי המשפחה"},503)}
}