import { json, sameOrigin, isAdmin } from "../../_lib/admin-auth.js";
const QUEUE="shabbat-screen-agent-queue.json",STATE="shabbat-screen-agent-state.json";
export async function onRequest({request,env}){
 if(!(await isAdmin(request,env)))return json({error:"נדרשת התחברות"},401);
 if(!env.PRODUCT_IMAGES)return json({error:"אחסון המסך אינו זמין"},503);
 try{
  if(request.method==="GET"){
   const [q,s]=await Promise.all([env.PRODUCT_IMAGES.get(QUEUE),env.PRODUCT_IMAGES.get(STATE)]);
   return json({queue:q?JSON.parse(await q.text()):[],state:s?JSON.parse(await s.text()):null});
  }
  if(request.method!=="POST")return json({error:"Method not allowed"},405);
  if(!sameOrigin(request))return json({error:"Request rejected"},403);
  const body=await request.json(),command=typeof body.command==="string"?body.command.trim():"";
  if(!command||command.length>8000)return json({error:"יש להזין פקודה עד 8,000 תווים"},400);
  const id=crypto.randomUUID(),obj=await env.PRODUCT_IMAGES.get(QUEUE),queue=obj?JSON.parse(await obj.text()):[];
  queue.push({id,command,createdAt:Date.now(),status:"pending"});
  await env.PRODUCT_IMAGES.put(QUEUE,JSON.stringify(queue.slice(-20)),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}});
  return json({success:true,id});
 }catch{return json({error:"פעולת הניהול נכשלה"},502)}
}