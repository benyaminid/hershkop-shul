import { json, sameOrigin, isAdmin } from "../../_lib/admin-auth.js";
const CONFIG_KEY = "shabbat-screen-config.json";
const HEARTBEAT_KEY = "shabbat-screen-heartbeat.json";
const ERROR_KEY = "shabbat-screen-error.json";
const AGENT_KEY = "shabbat-screen-agent-key.json";
export async function onRequest({request,env}) {
  if(!(await isAdmin(request,env))) return json({error:"נדרשת התחברות"},401);
  if(!env.PRODUCT_IMAGES) return json({error:"אחסון התמונות עדיין לא חובר"},503);
  if(request.method==="POST") {
    try { const body=await request.json(); const error=typeof body?.error==="string"?body.error.trim().slice(0,3000):""; if(!error) return json({error:"יש להזין הודעת שגיאה"},400); await env.PRODUCT_IMAGES.put(ERROR_KEY,JSON.stringify({error,receivedAt:Date.now()}),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}}); return json({success:true}); } catch { return json({error:"לא ניתן לשמור את הודעת השגיאה"},502); }
  }
  if(request.method==="GET") {
    try {
      const [configObject,heartbeatObject,errorObject,agentObject]=await Promise.all([env.PRODUCT_IMAGES.get(CONFIG_KEY),env.PRODUCT_IMAGES.get(HEARTBEAT_KEY),env.PRODUCT_IMAGES.get(ERROR_KEY),env.PRODUCT_IMAGES.get(AGENT_KEY)]);
      const config=configObject?JSON.parse(await configObject.text()):null;
      const heartbeat=heartbeatObject?JSON.parse(await heartbeatObject.text()):null;
      const lastError=errorObject?JSON.parse(await errorObject.text()):null;
      let agent=agentObject?JSON.parse(await agentObject.text()):null;
      if(!agent?.key){const bytes=new Uint8Array(32);crypto.getRandomValues(bytes);agent={key:Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("")};await env.PRODUCT_IMAGES.put(AGENT_KEY,JSON.stringify(agent),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}});}
      return json({configured:!!config,key:config?.key||null,agentKey:agent.key,enabled:config?.enabled===true,media:config?.media||null,defaultMedia:config?.defaultMedia||null,lastSeen:Number(heartbeat?.lastSeen)||null,screenDisplay:heartbeat?.display||null,lastError:lastError?.error||null,errorReceivedAt:Number(lastError?.receivedAt)||null});
    } catch { return json({error:"לא ניתן לקרוא את הגדרות המסך"},502); }
  }
  if(request.method!=="PUT") return json({error:"Method not allowed"},405);
  if(!sameOrigin(request)) return json({error:"Request rejected"},403);
  try {
    const body=await request.json();
    if(typeof body?.enabled!=="boolean"||typeof body?.key!=="string"||body.key.length<32||body.key.length>128) return json({error:"הגדרות המסך אינן תקינות"},400);
    const existing=await env.PRODUCT_IMAGES.get(CONFIG_KEY);
    const previous=existing?JSON.parse(await existing.text()):null;
    if(previous?.key&&previous.key!==body.key) return json({error:"מפתח המסך השתנה. טען מחדש את העמוד ונסה שוב."},409);
    await env.PRODUCT_IMAGES.put(CONFIG_KEY,JSON.stringify({key:body.key,agentKey:previous?.agentKey||null,enabled:body.enabled,media:previous?.media||null,defaultMedia:previous?.defaultMedia||null,updatedAt:Date.now()}),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}});
    return json({success:true,enabled:body.enabled});
  } catch { return json({error:"לא ניתן לשמור את הגדרות המסך"},502); }
}