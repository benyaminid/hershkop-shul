import{writeFamilyBatch}from "../../../_family/d1_writer.js";
const encoder=new TextEncoder(),MAX_BODY=1024*1024,MAX_SKEW_SECONDS=300;
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
function base64Url(bytes){let binary="";for(const b of new Uint8Array(bytes))binary+=String.fromCharCode(b);return btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}
function equal(a,b){if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0}
async function sign(secret,message){const key=await crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return base64Url(await crypto.subtle.sign("HMAC",key,encoder.encode(message)))}
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
export async function onRequest({request,env}){
 if(request.method!=="POST")return json({error:"METHOD_NOT_ALLOWED"},405);
 if(!env.FAMILY_DB||!env.SHEETS_SYNC_HMAC_SECRET||env.SHEETS_SYNC_HMAC_SECRET.length<32||!env.SHEETS_SYNC_ACTOR_EMAIL)return json({error:"IMPORT_NOT_CONFIGURED"},503);
 if(!(request.headers.get("content-type")||"").toLowerCase().startsWith("application/json"))return json({error:"UNSUPPORTED_MEDIA_TYPE"},415);
 const declared=Number(request.headers.get("content-length")||0);if(declared>MAX_BODY)return json({error:"PAYLOAD_TOO_LARGE"},413);
 const raw=await request.text();if(encoder.encode(raw).byteLength>MAX_BODY)return json({error:"PAYLOAD_TOO_LARGE"},413);
 const timestamp=request.headers.get("x-import-timestamp")||"",nonce=request.headers.get("x-import-nonce")||"",signature=request.headers.get("x-import-signature")||"";
 if(!/^\d{10}$/.test(timestamp)||!/^[A-Za-z0-9-]{16,80}$/.test(nonce))return json({error:"INVALID_SIGNATURE_HEADERS"},401);
 if(Math.abs(Math.floor(Date.now()/1000)-Number(timestamp))>MAX_SKEW_SECONDS)return json({error:"STALE_REQUEST"},401);
 const expected=await sign(env.SHEETS_SYNC_HMAC_SECRET,timestamp+"."+nonce+"."+raw);
 if(!equal(expected,signature.replace(/=+$/,"")))return json({error:"INVALID_SIGNATURE"},401);
 let input;try{input=JSON.parse(raw)}catch{return json({error:"INVALID_JSON"},400)}
 if(!input||input.change_source!=="SHEETS_SYNC"||!Array.isArray(input.operations)||input.operations.length<1||input.operations.length>100)return json({error:"INVALID_IMPORT_PAYLOAD"},400);
 const now=new Date().toISOString(),email=String(env.SHEETS_SYNC_ACTOR_EMAIL).trim().toLowerCase();
 const admin=await env.FAMILY_DB.prepare("SELECT admin_id FROM admin_users WHERE lower(google_account_email)=? AND is_active=1").bind(email).first();
 if(!admin)return json({error:"SYNC_ACTOR_NOT_AUTHORIZED"},403);
 try{
  await env.FAMILY_DB.prepare("DELETE FROM sync_nonces WHERE expires_at<=?").bind(now).run();
  await env.FAMILY_DB.prepare("INSERT INTO sync_nonces(nonce,created_at,expires_at) VALUES(?,?,?)").bind(nonce,now,new Date(Date.now()+86400000).toISOString()).run();
 }catch{return json({error:"REPLAY_DETECTED"},409)}
 const sessionId="sheets-sync:"+nonce;
 try{
  await env.FAMILY_DB.prepare("INSERT INTO auth_sessions(session_id,principal_type,user_id,google_account_email,family_id,expires_at,revoked_at,created_at) VALUES(?,'ADMIN',?,?,NULL,?,NULL,?)").bind(sessionId,admin.admin_id,email,new Date(Date.now()+60000).toISOString(),now).run();
  const result=await writeFamilyBatch({db:env.FAMILY_DB,sessionId,input:{...input,source_sheet:String(input.source_sheet||"תגובות לטופס 1"),change_source:"SHEETS_SYNC"},now});
  return json(result,200);
 }catch(e){return json({error:e?.code||"IMPORT_FAILED",message:String(e?.message||"Import failed").slice(0,200)},Number(e?.status)||400)}
 finally{await env.FAMILY_DB.prepare("DELETE FROM auth_sessions WHERE session_id=?").bind(sessionId).run()}
}