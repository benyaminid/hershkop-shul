import { json } from "../_lib/admin-auth.js";
const CONFIG_KEY = "shabbat-screen-config.json";
const HEARTBEAT_KEY = "shabbat-screen-heartbeat.json";
export async function onRequest({request,env}) {
  if(request.method!=="POST") return json({error:"Method not allowed"},405);
  if(!env.PRODUCT_IMAGES) return json({error:"אחסון המסך אינו זמין"},503);
  try {
    const body=await request.json();
    if(typeof body?.key!=="string"||body.key.length<32||body.key.length>128) return json({error:"קישור מסך לא תקין"},401);
    const object=await env.PRODUCT_IMAGES.get(CONFIG_KEY);
    if(!object) return json({error:"המסך עדיין לא הוגדר"},404);
    const config=JSON.parse(await object.text());
    if(config.key!==body.key) return json({error:"קישור המסך אינו תקף"},401);
    await env.PRODUCT_IMAGES.put(HEARTBEAT_KEY,JSON.stringify({lastSeen:Date.now()}),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}});
    return json({success:true});
  } catch { return json({error:"לא ניתן לעדכן את מצב המסך"},502); }
}
