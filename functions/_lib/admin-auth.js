export function json(body,status=200){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}})}
export function sameOrigin(request){const origin=request.headers.get("Origin");if(!origin)return false;try{return new URL(origin).origin===new URL(request.url).origin}catch{return false}}
const COOKIE="hershkop_google";
export async function isAdmin(request,env){
 try{
  if(!env.FAMILY_DB)return false;
  const item=(request.headers.get("Cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith(COOKIE+"="));
  if(!item)return false;
  const token=decodeURIComponent(item.slice(COOKIE.length+1));
  if(token.length<40||token.length>256)return false;
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
  const id=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
  const row=await env.FAMILY_DB.prepare("SELECT s.user_id FROM auth_sessions s JOIN admin_users a ON a.admin_id=s.user_id AND a.is_active=1 WHERE s.session_id=? AND s.principal_type='ADMIN' AND s.revoked_at IS NULL AND s.expires_at>?").bind(id,new Date().toISOString()).first();
  return !!row;
 }catch{return false}
}
