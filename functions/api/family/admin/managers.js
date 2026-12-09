import{json,isAdmin}from "../../../_lib/admin-auth.js";
import{principal}from "../../../_family/google_auth.js";
export async function onRequest({request,env}){
 if(request.method!=="GET")return json({error:"Method not allowed"},405);
 if(!env.FAMILY_DB)return json({error:"מאגר המשפחות אינו זמין"},503);
 try{
  const actor=await principal(request,env);
  if(actor?.type!=="ADMIN"&&!(await isAdmin(request,env)))return json({error:"נדרשת הרשאת מנהל"},401);
  const rows=await env.FAMILY_DB.prepare("SELECT google_account_email FROM admin_users WHERE is_active=1 ORDER BY lower(google_account_email)").all();
  return new Response(JSON.stringify({managers:(rows.results||[]).map(x=>String(x.google_account_email||"").trim().toLowerCase()).filter(Boolean)}),{headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
 }catch(e){console.error("Managers list failed",e?.message||"Unknown");return json({error:"לא ניתן לטעון את רשימת המנהלים"},503)}
}