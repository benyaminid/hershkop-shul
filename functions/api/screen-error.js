import { json } from "../_lib/admin-auth.js";
const CONFIG_KEY="shabbat-screen-config.json";
const ERROR_KEY="shabbat-screen-error.json";
export async function onRequest({request,env}) {
 if(request.method!=="POST") return json({error:"Method not allowed"},405);
 if(!env.PRODUCT_IMAGES) return json({error:"אחסון המסך אינו זמין"},503);
 const key=request.headers.get("X-Screen-Key")||"";
 if(key.length<32||key.length>128) return json({error:"קישור מסך לא תקין"},401);
 try {
  const object=await env.PRODUCT_IMAGES.get(CONFIG_KEY);
  if(!object) return json({error:"המסך עדיין לא הוגדר"},404);
  const config=JSON.parse(await object.text());
  if(config.key!==key) return json({error:"קישור המסך אינו תקף"},401);
  const body=await request.json(),error=typeof body?.error==="string"?body.error.trim().slice(0,3000):"";
  if(!error) return json({error:"לא התקבלה הודעת שגיאה"},400);
  await env.PRODUCT_IMAGES.put(ERROR_KEY,JSON.stringify({error,receivedAt:Date.now()}),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}});
  return json({success:true});
 } catch { return json({error:"לא ניתן לשמור את הודעת השגיאה"},502); }
}