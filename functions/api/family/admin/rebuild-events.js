import{json,sameOrigin}from "../../../_lib/admin-auth.js";
import{principal}from "../../../_family/google_auth.js";
import{rebuildEventOccurrences}from "../../../_family/event_generation.js";
export async function onRequest({request,env}){
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(!sameOrigin(request))return json({error:"בקשה לא מורשית"},403);
 const p=await principal(request,env);if(!p)return json({error:"נדרשת התחברות"},401);if(p.type!=="ADMIN")return json({error:"אין הרשאה"},403);
 if(!env.FAMILY_DB)return json({error:"מסד הנתונים אינו זמין"},503);
 try{return json({ok:true,...await rebuildEventOccurrences(env.FAMILY_DB)})}
 catch(e){console.error("Event occurrence rebuild failed",e?.status||e?.message||"Unknown");return json({error:"חישוב האירועים לא הושלם. הנתונים הקודמים נשמרו."},503)}
}