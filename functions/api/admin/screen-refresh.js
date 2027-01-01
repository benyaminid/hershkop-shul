import { json, sameOrigin, isAdmin } from "../../_lib/admin-auth.js";
const REFRESH_KEY="shabbat-screen-refresh.json";
export async function onRequest({request,env}) {
  if(request.method!=="POST") return json({error:"Method not allowed"},405);
  if(!(await isAdmin(request,env))) return json({error:"נדרשת התחברות"},401);
  if(!sameOrigin(request)) return json({error:"Request rejected"},403);
  if(!env.PRODUCT_IMAGES) return json({error:"אחסון המסך אינו זמין"},503);
  try {
    const refreshAt=Date.now();
    await env.PRODUCT_IMAGES.put(REFRESH_KEY,JSON.stringify({refreshAt}),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}});
    return json({success:true,refreshAt});
  } catch { return json({error:"לא ניתן לשלוח הוראת רענון למסך"},502); }
}
