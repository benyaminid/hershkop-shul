import { json } from "../_lib/admin-auth.js";
const AGENT="shabbat-screen-agent-key.json",CONFIG="shabbat-screen-config.json",QUEUE="shabbat-screen-agent-queue.json",STATE="shabbat-screen-agent-state.json";
export async function onRequest({request,env}){
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(!env.PRODUCT_IMAGES)return json({error:"Storage unavailable"},503);
 try{
  const obj=await env.PRODUCT_IMAGES.get(AGENT),saved=obj?JSON.parse(await obj.text()):null,key=request.headers.get("X-Agent-Key")||"";
  if(!saved?.key||key.length!==64||key!==saved.key)return json({error:"Unauthorized"},401);
  const body=await request.json();
  if(body.action==="poll"){
   const q=await env.PRODUCT_IMAGES.get(QUEUE),queue=q?JSON.parse(await q.text()):[],i=queue.findIndex(x=>x.status==="pending");
   let command=null;if(i>=0){queue[i].status="running";queue[i].startedAt=Date.now();command=queue[i];await env.PRODUCT_IMAGES.put(QUEUE,JSON.stringify(queue),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}});}
   const c=await env.PRODUCT_IMAGES.get(CONFIG),config=c?JSON.parse(await c.text()):null;
   const previousObj=await env.PRODUCT_IMAGES.get(STATE),previous=previousObj?JSON.parse(await previousObj.text()):{};
   await env.PRODUCT_IMAGES.put(STATE,JSON.stringify({lastSeen:Date.now(),enabled:config?.enabled===true,wakeStatus:body.wakeStatus||previous.wakeStatus||null}),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}});
   return json({command});
  }
  if(body.action==="result"&&typeof body.id==="string"){
   const q=await env.PRODUCT_IMAGES.get(QUEUE),queue=q?JSON.parse(await q.text()):[],item=queue.find(x=>x.id===body.id);
   if(!item)return json({error:"Command not found"},404);
   item.status="complete";item.completedAt=Date.now();item.output=String(body.output||"").slice(0,12000);item.exitCode=Number(body.exitCode)||0;
   await env.PRODUCT_IMAGES.put(QUEUE,JSON.stringify(queue),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}});
   const previousStateObj=await env.PRODUCT_IMAGES.get(STATE),previousState=previousStateObj?JSON.parse(await previousStateObj.text()):{};
   await env.PRODUCT_IMAGES.put(STATE,JSON.stringify({...previousState,lastSeen:Date.now(),lastCommand:item}),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}});
   return json({success:true});
  }
  return json({error:"Invalid action"},400);
 }catch{return json({error:"Agent operation failed"},502)}
}