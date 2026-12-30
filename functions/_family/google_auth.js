const COOKIE="hershkop_google", enc=new TextEncoder();
const b64=s=>{const x=atob(s.replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-s.length%4)%4));return Uint8Array.from(x,c=>c.charCodeAt(0))};
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
async function hash(s){return hex(await crypto.subtle.digest("SHA-256",enc.encode(s)))}
function getToken(r){const c=(r.headers.get("Cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith(COOKIE+"="));return c?decodeURIComponent(c.slice(COOKIE.length+1)):""}
export const setCookie=(v,n)=>COOKIE+"="+encodeURIComponent(v)+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age="+n;
export const clearCookie=()=>COOKIE+"=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0";
async function allowlisted(email,env){const listed=await env.FAMILY_DB.prepare("SELECT email FROM community_login_allowlist WHERE lower(email)=lower(?) AND is_active=1 LIMIT 1").bind(email).first();if(listed)return listed;return await env.FAMILY_DB.prepare("SELECT u.permission_id FROM user_permissions u JOIN families f ON f.family_id=u.family_id WHERE lower(u.google_account_email)=lower(?) AND u.approval_status='APPROVED' AND u.is_active=1 AND f.is_active=1 AND f.match_status='CONFIRMED' LIMIT 1").bind(email).first()}
async function approvedCommunityMember(email,env){return await env.FAMILY_DB.prepare("SELECT u.permission_id,u.family_id FROM user_permissions u JOIN families f ON f.family_id=u.family_id WHERE lower(u.google_account_email)=lower(?) AND u.approval_status='APPROVED' AND u.is_active=1 AND f.is_active=1 AND f.match_status='CONFIRMED' LIMIT 1").bind(email).first()}
export async function principal(request,env){
 if(!env.FAMILY_DB)return null;
 const t=getToken(request);if(!t||t.length<40)return null;
 const id=await hash(t),r=await env.FAMILY_DB.prepare("SELECT principal_type,user_id,google_account_email,family_id,expires_at,revoked_at FROM auth_sessions WHERE session_id=?").bind(id).first();
 if(r){
  if(r.revoked_at||Date.parse(r.expires_at)<=Date.now())return null;
  let familyId=r.family_id||null;
  if(r.principal_type==="ADMIN"){
   if(!await env.FAMILY_DB.prepare("SELECT admin_id FROM admin_users WHERE admin_id=? AND is_active=1").bind(r.user_id).first())return null;
   const member=await approvedCommunityMember(r.google_account_email,env);familyId=member?.family_id||null;
  }
  else if(r.principal_type==="FAMILY_USER"){if(!await allowlisted(r.google_account_email,env))return null;const p=await approvedCommunityMember(r.google_account_email,env);if(!p||p.family_id!==r.family_id)return null;}
  else return null;
  return{type:r.principal_type,userId:r.user_id,familyId};
 }
 const c=await env.FAMILY_DB.prepare("SELECT user_id,google_account_email,expires_at,revoked_at FROM community_auth_sessions WHERE session_id=?").bind(id).first();
 if(!c||c.revoked_at||Date.parse(c.expires_at)<=Date.now()||!await allowlisted(c.google_account_email,env))return null;
 return{type:"COMMUNITY_USER",userId:c.user_id,familyId:null};
}
export async function emailFor(request,env){
 const t=getToken(request);if(!t||!env.FAMILY_DB)return null;const id=await hash(t),now=new Date().toISOString();
 const a=await env.FAMILY_DB.prepare("SELECT google_account_email FROM auth_sessions WHERE session_id=? AND revoked_at IS NULL AND expires_at>?").bind(id,now).first();
 if(a)return a.google_account_email;
 const c=await env.FAMILY_DB.prepare("SELECT google_account_email FROM community_auth_sessions WHERE session_id=? AND revoked_at IS NULL AND expires_at>?").bind(id,now).first();
 return c?.google_account_email||null;
}
export async function profileNameFor(request,env){
 const t=getToken(request);if(!t||!env.FAMILY_DB)return null;const id=await hash(t),now=new Date().toISOString();
 const a=await env.FAMILY_DB.prepare("SELECT google_profile_name FROM auth_sessions WHERE session_id=? AND revoked_at IS NULL AND expires_at>?").bind(id,now).first();
 if(a)return a.google_profile_name||null;
 const c=await env.FAMILY_DB.prepare("SELECT google_profile_name FROM community_auth_sessions WHERE session_id=? AND revoked_at IS NULL AND expires_at>?").bind(id,now).first();
 return c?.google_profile_name||null;
}
export async function login(request,env){
 let stage="CONFIG_CHECK";
 try{
  if(!env.FAMILY_DB||!env.GOOGLE_CLIENT_ID)throw Error("AUTH_NOT_CONFIGURED");
  stage="REQUEST_PARSE";
  const body=await request.json();
  stage="TOKEN_PARSE";
  const parts=String(body.credential||"").split(".");
  if(parts.length!==3)throw Error("BAD_TOKEN");
  const h=JSON.parse(new TextDecoder().decode(b64(parts[0]))),c=JSON.parse(new TextDecoder().decode(b64(parts[1])));
  stage="CLAIMS_VALIDATE";
  if(h.alg!=="RS256"||!h.kid||!["accounts.google.com","https://accounts.google.com"].includes(c.iss)||c.aud!==env.GOOGLE_CLIENT_ID||!c.sub||!c.email||c.email_verified!==true||!Number.isFinite(c.exp)||c.exp<=Date.now()/1000||c.iat>Date.now()/1000+60)throw Error("BAD_CLAIMS");
  stage="GOOGLE_KEYS_FETCH";
  const kr=await fetch("https://www.googleapis.com/oauth2/v3/certs");if(!kr.ok)throw Error("GOOGLE_KEYS");
  stage="GOOGLE_KEY_LOOKUP";
  const jwks=await kr.json(),jwk=(jwks.keys||[]).find(k=>k.kid===h.kid&&k.alg==="RS256");if(!jwk)throw Error("KEY_NOT_FOUND");
  stage="SIGNATURE_VERIFY";
  const key=await crypto.subtle.importKey("jwk",jwk,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
  if(!await crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,b64(parts[2]),enc.encode(parts[0]+"."+parts[1])))throw Error("BAD_SIGNATURE");
  stage="NONCE_VALIDATE";
  if(typeof body.nonce!=="string"||body.nonce.length<32||c.nonce!==body.nonce)throw Error("BAD_NONCE");
  stage="NONCE_HASH";
  const nonceHash=await hash(body.nonce);
  stage="NONCE_DELETE";
  const consumed=await env.FAMILY_DB.prepare("DELETE FROM google_auth_nonces WHERE nonce_hash=? AND expires_at>?").bind(nonceHash,new Date().toISOString()).run();
  stage="NONCE_RESULT";
  if(!consumed.meta||consumed.meta.changes!==1)throw Error("BAD_NONCE");
  stage="ACCOUNT_LOOKUP";
  const email=String(c.email).trim().toLowerCase();
  const a=await env.FAMILY_DB.prepare("SELECT admin_id FROM admin_users WHERE lower(google_account_email)=lower(?) AND is_active=1").bind(email).first();
  let role,uid,familyId=null;
  if(a){role="ADMIN";uid=a.admin_id;}
  else{
   stage="COMMUNITY_ALLOWLIST_CHECK";
   if(!await allowlisted(email,env))throw Error("NOT_AUTHORIZED");
   stage="COMMUNITY_MEMBER_CHECK";
   const member=await approvedCommunityMember(email,env);
   role=member?"FAMILY_USER":"COMMUNITY_USER";uid=String(c.sub);familyId=member?.family_id||null;
  }
  const raw=crypto.getRandomValues(new Uint8Array(32)),token=Array.from(raw,x=>x.toString(16).padStart(2,"0")).join(""),sid=await hash(token),now=new Date().toISOString(),expires=new Date(Date.now()+604800000).toISOString();
  stage=role==="COMMUNITY_USER"?"COMMUNITY_SESSION_INSERT":"AUTH_SESSION_INSERT";
  if(role==="COMMUNITY_USER"){
   await env.FAMILY_DB.prepare("INSERT INTO community_auth_sessions(session_id,user_id,google_account_email,expires_at,created_at,google_profile_name) VALUES(?,?,?,?,?,?)").bind(sid,uid,email,expires,now,String(c.name||"").trim().slice(0,160)||null).run();
  }else{
   await env.FAMILY_DB.prepare("INSERT INTO auth_sessions(session_id,principal_type,user_id,google_account_email,family_id,expires_at,created_at,google_profile_name) VALUES(?,?,?,?,?,?,?,?)").bind(sid,role,uid,email,familyId,expires,now,String(c.name||"").trim().slice(0,160)||null).run();
  }
  return{token,role};
 }catch(error){
  if(error&&typeof error==="object")error.authStage=stage;
  throw error;
 }
}
export async function revoke(request,env){
 const t=getToken(request);if(t&&env.FAMILY_DB){const id=await hash(t),now=new Date().toISOString();await env.FAMILY_DB.prepare("UPDATE auth_sessions SET revoked_at=? WHERE session_id=? AND revoked_at IS NULL").bind(now,id).run();await env.FAMILY_DB.prepare("UPDATE community_auth_sessions SET revoked_at=? WHERE session_id=? AND revoked_at IS NULL").bind(now,id).run();}
}
export async function sessionIdFor(request){const t=getToken(request);return t?await hash(t):null}
