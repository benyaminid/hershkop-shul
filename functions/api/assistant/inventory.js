import { json } from "../../_lib/admin-auth.js";
import { applyInventoryBatch } from "../../_lib/inventory.js";

function equalSecret(a,b){
 if(typeof a!=="string"||typeof b!=="string"||!a||a.length!==b.length)return false;
 let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;
}
function norm(s){
 return String(s||"").normalize("NFKC").replace(/[\u200e\u200f\u202a-\u202e]/g,"").replace(/[״\\"'׳]/g,"").replace(/\s+/g," ").trim().toLowerCase();
}
async function readProducts(env){
 const object=await env.PRODUCT_IMAGES.get("products.json");
 if(!object)throw new Error("ProductsMissing");
 const records=JSON.parse(await object.text());
 if(!Array.isArray(records))throw new Error("ProductsInvalid");
 return records;
}
export async function onRequest({request,env}){
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 const supplied=request.headers.get("X-Assistant-Secret");
 if(!env.ASSISTANT_API_SECRET||!equalSecret(supplied,env.ASSISTANT_API_SECRET))return json({error:"Unauthorized"},401);
 if(!env.PRODUCT_IMAGES||!env.INVENTORY_DB)return json({error:"Inventory service is not configured"},503);
 let body;try{const raw=await request.text();if(raw.length>4000)return json({error:"Request too large"},413);body=JSON.parse(raw)}catch{return json({error:"Invalid JSON"},400)}
 const selector=body.productId!==undefined?String(body.productId):String(body.productName||""),action=String(body.action||"adjust"),amount=Number(body.amount);
 if(!selector||!["set","increase","decrease"].includes(action)||!Number.isSafeInteger(amount)||amount<0||amount>1000000)return json({error:"Invalid product or stock amount"},400);
 if(action!=="set"&&amount===0)return json({error:"Adjustment amount must be greater than zero"},400);
 let records;try{records=await readProducts(env)}catch(e){console.error("Assistant catalog read failed",e.message);return json({error:"Could not read product catalog"},502)}
 const matches=records.filter(r=>body.productId!==undefined?String(r.fields?.["Legacy ID"]??r.id)===selector:norm(r.fields?.Name)===norm(selector));
 if(matches.length!==1)return json({error:matches.length?"More than one product matched":"Product not found"},409);
 const record=matches[0];
 const suppliedOperationId=String(body.operationId||"").trim();
 if(suppliedOperationId&&!/^[A-Za-z0-9:_-]{1,140}$/.test(suppliedOperationId))return json({error:"Invalid operationId"},400);
 if(!suppliedOperationId&&action!=="set")return json({error:"operationId is required for increase/decrease to prevent duplicate stock changes"},400);
 const operationId=suppliedOperationId||crypto.randomUUID();
 try{
  const result=await applyInventoryBatch(env,{
   batchId:"assistant-"+operationId,
   operations:[{productId:record.id,action,amount}]
  });
  if(!result.ok)return json({error:result.reason==="idempotency_conflict"?"operationId was already used for another change":"Product stock is missing or the requested change is outside the allowed range"},409);
  const stock=result.items[0];
  return json({success:true,duplicate:result.duplicate,product:{id:record.fields["Legacy ID"]??record.id,name:record.fields.Name},action,before:stock.before,after:stock.after,amount,operationId,updatedAt:new Date().toISOString()});
 }catch(e){
  console.error("Assistant inventory transaction failed",e.message);
  return json({error:"Inventory update failed"},502);
 }
}
