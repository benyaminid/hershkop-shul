import { json, sameOrigin, isAdmin } from "../../_lib/admin-auth.js";
const CONFIG_KEY="shabbat-screen-config.json", STATE_KEY="shabbat-remote-state.json";
async function read(env,key){const o=await env.PRODUCT_IMAGES.get(key);return o?JSON.parse(await o.text()):null}
async function write(env,key,value){await env.PRODUCT_IMAGES.put(key,JSON.stringify(value),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}})}
export async function onRequest({request,env}){
 if(!(await isAdmin(request,env)))return json({error:"נדרשת התחברות"},401);
 if(!env.PRODUCT_IMAGES)return json({error:"אחסון המסך אינו זמין"},503);
 if(request.method==="GET"){
  try{const [c,s]=await Promise.all([read(env,CONFIG_KEY),read(env,STATE_KEY)]);return json({paired:!!c?.remoteAgentHash,online:Number(s?.lastPoll)>Date.now()-30000,lastPoll:s?.lastPoll||null,command:s?.command||null,result:s?.result||null})}
  catch{return json({error:"לא ניתן לקרוא מצב שליטה מרחוק"},502)}
 }
 if(request.method!=="POST"||!sameOrigin(request))return json({error:"Request rejected"},403);
 try{
  const body=await request.json(),config=await read(env,CONFIG_KEY);
  if(!config?.key)return json({error:"יש להגדיר תחילה את מסך שבת"},409);
  const state=await read(env,STATE_KEY)||{};
  if(body.action==="pair"){
   const bytes=new Uint8Array(32);crypto.getRandomValues(bytes);
   const token=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
   const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
   config.remoteAgentHash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
   await write(env,CONFIG_KEY,config);
   await write(env,STATE_KEY,{lastPoll:null,command:null,result:null});
   return json({token});
  }
  if(body.action==="revoke"){
   delete config.remoteAgentHash;await write(env,CONFIG_KEY,config);await write(env,STATE_KEY,{lastPoll:null,command:null,result:null});return json({success:true});
  }
  if(body.action==="command"){
   const command=typeof body.command==="string"?body.command.trim():"";
   if(!command||command.length>12000)return json({error:"הפקודה ריקה או ארוכה מדי (עד 12,000 תווים)"},400);
   if(!config.remoteAgentHash)return json({error:"יש להתקין תחילה את הסוכן במחשב"},409);
   if(state.command?.status==="running")return json({error:"כבר מתבצעת פקודה. המתן לסיום."},409);
   const id=crypto.randomUUID();state.command={id,command,status:"queued",createdAt:Date.now()};state.result=null;await write(env,STATE_KEY,state);return json({success:true,id});
  }
  return json({error:"פעולה לא מוכרת"},400);
 }catch{return json({error:"פעולת השליטה נכשלה"},502)}
}