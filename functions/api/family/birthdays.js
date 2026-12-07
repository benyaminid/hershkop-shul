import{json}from "../../_lib/admin-auth.js";
import{principal}from "../../_family/google_auth.js";
function currentWeekIsrael(requested){
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jerusalem",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
 const v=Object.fromEntries(parts.map(x=>[x.type,x.value]));
 const today=new Date(Date.UTC(Number(v.year),Number(v.month)-1,Number(v.day)));\n let start=today;\n if(requested){if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(requested))return null;const picked=new Date(requested+"T00:00:00Z");if(Number.isNaN(picked.getTime())||picked.toISOString().slice(0,10)!==requested)return null;start=picked;}
 start.setUTCDate(start.getUTCDate()-start.getUTCDay());
 const end=new Date(start);end.setUTCDate(end.getUTCDate()+6);
 const fmt=d=>d.toISOString().slice(0,10);
 return{weekStart:fmt(start),weekEnd:fmt(end)};
}
export async function onRequest({request,env}){
 if(request.method!=="GET")return json({error:"Method not allowed"},405);
 if(!await principal(request,env))return json({error:"נדרשת התחברות Google"},401);
 try{
  const selected=new URL(request.url).searchParams.get("weekOf");\n  const week=currentWeekIsrael(selected);\n  if(!week)return json({error:"תאריך השבוע אינו תקין"},400);\n  const {weekStart,weekEnd}=week;
  const r=await env.FAMILY_DB.prepare("SELECT DISTINCT p.first_name AS firstName,p.last_name AS lastName,e.event_date AS date,e.hebrew_date AS hebrewDate FROM event_occurrences e JOIN persons p ON p.person_id=e.subject_person_id AND p.family_id=e.family_id JOIN families f ON f.family_id=p.family_id WHERE e.event_type='BIRTHDAY' AND e.calculation_status='READY' AND p.publish_birthday=1 AND p.is_active=1 AND f.is_active=1 AND f.match_status='CONFIRMED' AND e.event_date>=? AND e.event_date<=? ORDER BY e.event_date,p.first_name").bind(weekStart,weekEnd).all();
  return json({weekStart,weekEnd,birthdays:(r.results||[]).map(x=>({name:[x.firstName,x.lastName].filter(Boolean).join(" "),date:x.date,hebrewDate:x.hebrewDate}))});
 }catch(e){console.error("Shared birthdays query failed",e?.message||"Unknown");return json({error:"לא ניתן לטעון ימי הולדת"},503)}
}