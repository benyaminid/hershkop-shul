import { json, sameOrigin, isAdmin } from "../../_lib/admin-auth.js";
const KEY="shabbat-remote-control.json";
async function readState(env){const o=await env.PRODUCT_IMAGES.get(KEY);return o?JSON.parse(await o.text()):null}
async function writeState(env,state){await env.PRODUCT_IMAGES.put(KEY,JSON.stringify(state),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}})}
function randomToken(){const b=new Uint8Array(32);crypto.getRandomValues(b);return Array.from(b,x=>x.toString(16).padStart(2,"0")).join("")}
async function hash(token){const d=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));return Array.from(new Uint8Array(d),b=>b.toString(16).padStart(2,"0")).join("")}
export async function onRequest({request,env}) {
 if(!(await isAdmin(request,env)))return json({error:"נדרשת התחברות"},401);
 if(!env.PRODUCT_IMAGES)return json({error:"אחסון המסך אינו זמין"},503);
 if(request.method==="GET"){
  try{const s=await readState(env);return json({paired:!!s?.tokenHash,lastSeen:Number(s?.lastSeen)||null,pending:!!s?.pending,result:s?.result||null})}catch{return json({error:"לא ניתן לקרוא מצב שליטה מרחוק"},502)}
 }
 if(request.method!=="POST"||!sameOrigin(request))return json({error:"Request rejected"},403);
 try{
  const body=await request.json();let s=await readState(env)||{};
  if(body?.action==="pair"){
   const token=randomToken();s={tokenHash:await hash(token),pairedAt:Date.now(),lastSeen:s.lastSeen||null,pending:null,result:null};
   await writeState(env,s);return json({success:true,token});
  }
  if(body?.action==="run"){
   const command=typeof body.command==="string"?body.command.trim():"";
   if(!command||command.length>12000)return json({error:"יש להזין פקודה באורך של עד 12,000 תווים"},400);
   if(!s.tokenHash)return json({error:"המחשב עדיין לא הותאם"},409);
   if(s.pending)return json({error:"כבר ממתינה פקודה לביצוע"},409);
   const id=crypto.randomUUID();s.pending={id,command,createdAt:Date.now()};s.result=null;await writeState(env,s);return json({success:true,id});
  }
  if(body?.action==="clear"){
   s.pending=null;s.result=null;await writeState(env,s);return json({success:true});
  }
  return json({error:"פעולה לא מוכרת"},400);
 }catch{return json({error:"לא ניתן לשמור את פעולת השליטה"},502)}
}
