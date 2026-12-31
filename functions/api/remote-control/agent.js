import { json } from "../../_lib/admin-auth.js";
const KEY = "shabbat-remote-control.json";
async function readState(env){const o=await env.PRODUCT_IMAGES.get(KEY);return o?JSON.parse(await o.text()):null}
async function writeState(env,state){await env.PRODUCT_IMAGES.put(KEY,JSON.stringify(state),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}})}
async function authorized(request,state){const h=request.headers.get("Authorization")||"";const token=h.startsWith("Bearer ")?h.slice(7):"";if(!token||!state?.tokenHash)return false;const d=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));const hash=Array.from(new Uint8Array(d),b=>b.toString(16).padStart(2,"0")).join("");return hash===state.tokenHash}
export async function onRequest({request,env}) {
 if(!env.PRODUCT_IMAGES)return json({error:"Remote control storage unavailable"},503);
 if(request.method!=="GET"&&request.method!=="POST")return json({error:"Method not allowed"},405);
 try{
  const state=await readState(env);if(!state||!(await authorized(request,state)))return json({error:"Unauthorized"},401);
  if(request.method==="GET"){
   state.lastSeen=Date.now();
   const command=state.pending||null;
   if(command)state.pending=null;
   await writeState(env,state);
   return json({command});
  }
  const body=await request.json();
  if(!body||typeof body.id!=="string"||body.id.length>80||typeof body.output!=="string")return json({error:"Invalid result"},400);
  state.result={id:body.id,output:body.output.slice(0,30000),exitCode:Number.isInteger(body.exitCode)?body.exitCode:null,completedAt:Date.now()};
  await writeState(env,state);
  return json({success:true});
 }catch{return json({error:"Remote agent request failed"},502)}
}
