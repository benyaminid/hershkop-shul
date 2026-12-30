import{json}from "../../../_lib/admin-auth.js";
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
const b64=b=>{let s="";for(const x of b)s+=String.fromCharCode(x);return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")};
export async function onRequest({request,env}){
 if(request.method!=="GET")return json({error:"Method not allowed"},405);
 if(!env.FAMILY_DB||!env.GOOGLE_CLIENT_ID)return json({clientId:null,nonce:null,code:"AUTH_NOT_CONFIGURED:CONFIG_CHECK"},503);
 let stage="NONCE_GENERATE";
 try{
  const raw=crypto.getRandomValues(new Uint8Array(32)),nonce=b64(raw),nonceHash=hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(nonce))),now=new Date().toISOString(),expires=new Date(Date.now()+300000).toISOString();
  stage="NONCE_CLEANUP";
  await env.FAMILY_DB.prepare("DELETE FROM google_auth_nonces WHERE expires_at<=?").bind(now).run();
  stage="NONCE_INSERT";
  await env.FAMILY_DB.prepare("INSERT INTO google_auth_nonces(nonce_hash,created_at,expires_at) VALUES(?,?,?)").bind(nonceHash,now,expires).run();
  return json({clientId:env.GOOGLE_CLIENT_ID,nonce});
 }catch(e){
  const diagnostic="NONCE_PREPARATION_ERROR:"+stage;
  console.error("[google-auth-diagnostic]",JSON.stringify({event:"google_nonce_creation_failed",diagnostic,errorName:String(e?.name||"Error").slice(0,80),errorMessage:String(e?.message||"unknown").slice(0,500)}));
  return json({clientId:null,nonce:null,error:"לא ניתן להתחיל התחברות",code:diagnostic},503);
 }
}