import{json}from "../../_lib/admin-auth.js";
import{principal}from "../../_family/google_auth.js";
export async function onRequest({request,env}){
 if(request.method!=="GET")return json({error:"Method not allowed"},405);
 const p=await principal(request,env);if(!p)return json({error:"נדרשת התחברות"},401);if(!["FAMILY_USER","ADMIN"].includes(p.type)||!p.familyId)return json({error:"אין הרשאה"},403);
 try{
  const family=await env.FAMILY_DB.prepare("SELECT family_id AS id,family_name AS name FROM families WHERE family_id=? AND is_active=1 AND match_status='CONFIRMED'").bind(p.familyId).first();
  if(!family)return json({error:"המשפחה אינה מאושרת"},403);
  const [people,deceased,links]=await Promise.all([
   env.FAMILY_DB.prepare(`SELECT p.person_id AS id,p.role,p.child_index AS childIndex,p.first_name AS firstName,p.last_name AS lastName,p.nickname,p.phone_number AS phoneNumber,p.gender,p.tribal_status AS tribalStatus,p.publish_birthday AS publishBirthday,p.version AS personVersion,b.birth_gregorian_date AS gregorianDate,COALESCE(b.birth_hebrew_day_text,CAST(b.birth_hebrew_day AS TEXT)) AS hebrewDay,b.birth_hebrew_month AS hebrewMonth,COALESCE(b.birth_hebrew_year_text,CAST(b.birth_hebrew_year AS TEXT)) AS hebrewYear,b.born_after_sunset AS afterSunset,b.date_status AS dateStatus,b.version AS birthVersion FROM persons p LEFT JOIN person_birth_dates b ON b.person_id=p.person_id AND b.family_id=p.family_id WHERE p.family_id=? AND p.is_active=1 ORDER BY CASE p.role WHEN 'HEAD' THEN 0 WHEN 'SPOUSE' THEN 1 ELSE 2 END,p.child_index`).bind(p.familyId).all(),
   env.FAMILY_DB.prepare("SELECT deceased_parent_id AS id,parent_role AS role,full_name AS fullName,death_gregorian_date AS gregorianDate,COALESCE(death_hebrew_day_text,CAST(death_hebrew_day AS TEXT)) AS hebrewDay,death_hebrew_month AS hebrewMonth,COALESCE(death_hebrew_year_text,CAST(death_hebrew_year AS TEXT)) AS hebrewYear,death_after_sunset AS afterSunset,date_status AS dateStatus,version FROM deceased_parents WHERE family_id=? ORDER BY CASE parent_role WHEN 'FATHER' THEN 0 ELSE 1 END,full_name").bind(p.familyId).all(),
   env.FAMILY_DB.prepare(`SELECT l.link_id AS id,l.deceased_parent_id AS deceasedParentId,l.person_id AS personId,l.relation_type AS relationType,l.is_active AS active,l.version,p.first_name AS firstName,p.last_name AS lastName FROM parent_child_links l JOIN persons p ON p.person_id=l.person_id AND p.family_id=l.family_id WHERE l.family_id=? ORDER BY l.deceased_parent_id,p.role,p.child_index`).bind(p.familyId).all()
  ]);
  const peopleRows=people.results||[],headStatus=peopleRows.find(x=>x.role==="HEAD")?.tribalStatus||"UNKNOWN";
  return json({family,people:peopleRows.map(x=>x.role==="CHILD"?{...x,tribalStatus:x.gender==="M"?headStatus:x.gender==="F"?"NOT_APPLICABLE":"UNKNOWN"}:x),deceasedParents:deceased.results||[],links:(links.results||[]).map(x=>({...x,active:Number(x.active)===1}))});
 }catch(e){console.error("Family profile query failed",e?.message||"Unknown");return json({error:"לא ניתן לטעון את פרטי המשפחה"},503)}
}