import { json } from "../_lib/admin-auth.js";
const CONFIG_KEY="shabbat-screen-config.json",STATE_KEY="shabbat-remote-state.json";
async function read(env,key){const o=await env.PRODUCT_IMAGES.get(key);return o?JSON.parse(await o.text()):null}
async function write(env,key,value){await env.PRODUCT_IMAGES.put(key,JSON.stringify(value),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}})}
export async function onRequest({request,env}){
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(!env.PRODUCT_IMAGES)return json({error:"Storage unavailable"},503);
 const token=request.headers.get("X-Agent-Token")||"";
 if(!/^[a-f0-9]{64}$/.test(token))return json({error:"Unauthorized"},401);
 try{
  const c=await read(env,CONFIG_KEY);if(!c?.remoteAgentHash)return json({error:"Agent not paired"},401);
  const d=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
  const hash=Array.from(new Uint8Array(d),b=>b.toString(16).padStart(2,"0")).join("");
  if(hash!==c.remoteAgentHash)return json({error:"Unauthorized"},401);
  const body=await request.json(),s=await read(env,STATE_KEY)||{};
  if(body.action==="poll"){
   s.lastPoll=Date.now();
   let command=null;
   if(s.command?.status==="queued"){s.command.status="running";s.command.startedAt=Date.now();command={id:s.command.id,command:s.command.command}}
   await write(env,STATE_KEY,s);return json({command});
  }
  if(body.action==="result"){
   if(typeof body.id!=="string"||body.id!==s.command?.id||s.command.status!=="running")return json({error:"Unknown command"},409);
   s.command.status="complete";s.command.finishedAt=Date.now();
   s.result={id:body.id,exitCode:Number(body.exitCode)||0,stdout:String(body.stdout||"").slice(0,30000),stderr:String(body.stderr||"").slice(0,12000),finishedAt:Date.now()};
   await write(env,STATE_KEY,s);return json({success:true});
  }
  return json({error:"Unknown action"},400);
 }catch{return json({error:"Agent request failed"},502)}
}