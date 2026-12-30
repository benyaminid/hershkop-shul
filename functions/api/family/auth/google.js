import{json,sameOrigin}from "../../../_lib/admin-auth.js";import{login,setCookie}from "../../../_family/google_auth.js";
const SAFE_CODES=new Set(["AUTH_NOT_CONFIGURED","BAD_TOKEN","BAD_CLAIMS","GOOGLE_KEYS","KEY_NOT_FOUND","BAD_SIGNATURE","BAD_NONCE","NOT_AUTHORIZED"]);
export async function onRequest({request,env}){
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(!sameOrigin(request))return json({error:"בקשה לא מורשית"},403);
 try{
  const x=await login(request,env);
  return new Response(JSON.stringify({authenticated:true,role:x.role}),{headers:{"Content-Type":"application/json","Cache-Control":"no-store","Set-Cookie":setCookie(x.token,604800)}});
 }catch(e){
  const code=SAFE_CODES.has(e?.message)?e.message:"UNEXPECTED_AUTH_ERROR";
  const stage=String(e?.authStage||"REQUEST_OR_ROUTE").replace(/[^A-Z0-9_]/g,"").slice(0,48)||"REQUEST_OR_ROUTE";
  const errorName=String(e?.name||"Error").replace(/[^A-Za-z0-9_]/g,"").slice(0,40)||"Error";
  const errorDetail=String(e?.message||"unknown").replace(/[\\r\\n\\t]/g," ").replace(/[^A-Za-z0-9 _.:/-]/g,"").slice(0,160);
  const diagnostic=code+":"+stage+":"+errorName+":"+errorDetail;
  console.error("[google-auth-diagnostic]",JSON.stringify({event:"google_login_failed",diagnostic,errorName,errorMessage:String(e?.message||"unknown").slice(0,500)}));
  return json({error:e.message==="AUTH_NOT_CONFIGURED"?"התחברות Google עדיין לא הוגדרה":e.message==="NOT_AUTHORIZED"?"חשבון Google זה עדיין לא אושר כחבר בקהילה":"לא ניתן לאמת את חשבון Google",code:diagnostic},e.message==="AUTH_NOT_CONFIGURED"?503:e.message==="NOT_AUTHORIZED"?403:401);
 }
}