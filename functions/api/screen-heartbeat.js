import { json } from "../_lib/admin-auth.js";
const CONFIG_KEY = "shabbat-screen-config.json";
const HEARTBEAT_KEY = "shabbat-screen-heartbeat.json";
export async function onRequest({request,env}) {
  if(request.method!=="POST") return json({error:"Method not allowed"},405);
  if(!env.PRODUCT_IMAGES) return json({error:"אחסון המסך אינו זמין"},503);
  try {
    const key=request.headers.get("X-Screen-Key")||"";
    if(key.length<32||key.length>128) return json({error:"קישור מסך לא תקין"},401);
    const object=await env.PRODUCT_IMAGES.get(CONFIG_KEY);
    if(!object) return json({error:"המסך עדיין לא הוגדר"},404);
    const config=JSON.parse(await object.text());
    if(config.key!==key) return json({error:"קישור המסך אינו תקף"},401);
    const body=await request.json().catch(()=>({}));
    const report={
      lastSeen:Date.now(),
      display:body&&typeof body.display==="object"?{
        name:typeof body.display.name==="string"?body.display.name.slice(0,180):"",
        type:typeof body.display.type==="string"?body.display.type.slice(0,80):"",
        state:typeof body.display.state==="string"?body.display.state.slice(0,80):"",
        detail:typeof body.display.detail==="string"?body.display.detail.slice(0,300):"",
        loadedAt:Number(body.display.loadedAt)||0
      }:null
    };
    await env.PRODUCT_IMAGES.put(HEARTBEAT_KEY,JSON.stringify(report),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}});
    return json({success:true});
  } catch { return json({error:"לא ניתן לעדכן את מצב המסך"},502); }
}
