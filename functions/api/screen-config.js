import { json } from "../_lib/admin-auth.js";

const CONFIG_KEY = "shabbat-screen-config.json";
export async function onRequest({request,env}) {
  if(request.method!=="GET") return json({error:"Method not allowed"},405);
  if(!env.PRODUCT_IMAGES) return json({error:"אחסון המסך אינו זמין"},503);
  const key=request.headers.get("X-Screen-Key")||"";
  if(key.length<32||key.length>128) return json({error:"קישור מסך לא תקין"},401);
  try {
    const object=await env.PRODUCT_IMAGES.get(CONFIG_KEY);
    if(!object) return json({error:"המסך עדיין לא הוגדר"},404);
    const config=JSON.parse(await object.text());
    if(typeof config.key!=="string"||config.key!==key) return json({error:"קישור המסך אינו תקף"},401);
    const refreshObject=await env.PRODUCT_IMAGES.get("shabbat-screen-refresh.json");
    const refresh=refreshObject?JSON.parse(await refreshObject.text()):null;
    return json({enabled:config.enabled===true,media:config.media||null,defaultMedia:config.defaultMedia||null,refreshAt:Number(refresh?.refreshAt)||0});
  } catch { return json({error:"לא ניתן לקרוא את הגדרות המסך"},502); }
}
