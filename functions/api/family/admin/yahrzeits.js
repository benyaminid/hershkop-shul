import{json}from "../../../_lib/admin-auth.js";
import{principal}from "../../../_family/google_auth.js";
export async function onRequest({request,env}){
 if(request.method!=="GET")return json({error:"Method not allowed"},405);
 const p=await principal(request,env);if(!p)return json({error:"נדרשת התחברות"},401);if(p.type!=="ADMIN")return json({error:"אין הרשאה"},403);
 if(!env.FAMILY_DB)return json({error:"מסד הנתונים אינו זמין"},503);
 try{const r=await env.FAMILY_DB.prepare(`SELECT d.deceased_parent_id AS id,d.parent_role AS role,d.full_name AS name,d.death_gregorian_date AS gregorianDate,COALESCE(d.death_hebrew_day_text,CAST(d.death_hebrew_day AS TEXT)) AS hebrewDay,d.death_hebrew_month AS hebrewMonth,COALESCE(d.death_hebrew_year_text,CAST(d.death_hebrew_year AS TEXT)) AS hebrewYear,d.death_after_sunset AS afterSunset,d.date_status AS status,f.family_id AS familyId,f.family_name AS familyName,f.match_status AS familyStatus,(SELECT COUNT(*) FROM parent_child_links l WHERE l.deceased_parent_id=d.deceased_parent_id AND l.is_active=1 AND l.relation_type='BIOLOGICAL') AS linkedPeople FROM deceased_parents d JOIN families f ON f.family_id=d.family_id WHERE f.is_active=1 ORDER BY f.family_name,d.parent_role,d.full_name`).all();return json({yahrzeits:(r.results||[]).map(x=>({...x,linkedPeople:Number(x.linkedPeople)}))})}
 catch(e){console.error("Private yahrzeit query failed",e?.message||"Unknown");return json({error:"לא ניתן לטעון את רשימת האזכרות"},503)}
}