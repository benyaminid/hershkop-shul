import{json,sameOrigin}from "../../_lib/admin-auth.js";import{revoke,clearCookie}from "../../_family/google_auth.js";
export async function onRequest({request,env}){
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(!sameOrigin(request))return json({error:"בקשה לא מורשית"},403);
 try{await revoke(request,env)}catch{}
 return new Response('{"success":true}',{headers:{"Content-Type":"application/json","Cache-Control":"no-store","Set-Cookie":clearCookie()+" , hershkop_admin=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0"}});
}
