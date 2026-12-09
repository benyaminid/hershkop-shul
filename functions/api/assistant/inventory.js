import { json } from "../../_lib/admin-auth.js";
function equalSecret(a,b){if(typeof a!=="string"||typeof b!=="string"||!a||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0}
function norm(s){return String(s||"").normalize("NFKC").replace(/[\u200e\u200f\u202a-\u202e]/g,"").replace(/[״\\"'׳]/g,"").replace(/\s+/g," ").trim().toLowerCase()}
async function readProducts(env){const object=await env.PRODUCT_IMAGES.get("products.json");if(!object)throw new Error("ProductsMissing");const records=JSON.parse(await object.text());if(!Array.isArray(records))throw new Error("ProductsInvalid");return records}
async function saveProducts(env,records){await env.PRODUCT_IMAGES.put("products.json",JSON.stringify(records),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}})}
export async function onRequest({request,env}){
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 const supplied=request.headers.get("X-Assistant-Secret");
 if(!env.ASSISTANT_API_SECRET||!equalSecret(supplied,env.ASSISTANT_API_SECRET))return json({error:"Unauthorized"},401);
 if(!env.PRODUCT_IMAGES)return json({error:"Product storage is not configured"},503);
 let body;try{const raw=await request.text();if(raw.length>4000)return json({error:"Request too large"},413);body=JSON.parse(raw)}catch{return json({error:"Invalid JSON"},400)}
 const selector=body.productId!==undefined?String(body.productId):String(body.productName||""),action=String(body.action||"adjust"),amount=Number(body.amount);
 if(!selector||!["set","increase","decrease"].includes(action)||!Number.isSafeInteger(amount)||amount<0||amount>100000)return json({error:"Invalid product or stock amount"},400);
 if(action!=="set"&&amount===0)return json({error:"Adjustment amount must be greater than zero"},400);
 let records;try{records=await readProducts(env)}catch(e){console.error("Assistant inventory read failed",e.message);return json({error:"Could not read product inventory"},502)}
 const matches=records.filter(r=>body.productId!==undefined?String(r.fields?.["Legacy ID"]??r.id)===selector:norm(r.fields?.Name)===norm(selector));
 if(matches.length!==1)return json({error:matches.length?"More than one product matched":"Product not found"},409);
 const record=matches[0],before=record.fields?.Stock;
 if(!Number.isSafeInteger(before)||before<0)return json({error:"Product stock is not configured as a non-negative integer"},409);
 const after=action==="set"?amount:action==="increase"?before+amount:before-amount;
 if(!Number.isSafeInteger(after)||after<0||after>1000000)return json({error:"Requested stock would be outside the allowed range"},409);
 record.fields={...record.fields,Stock:after};
 try{await saveProducts(env,records)}catch(e){console.error("Assistant inventory write failed",e.message);return json({error:"Inventory update failed"},502)}
 return json({success:true,product:{id:record.fields["Legacy ID"]??record.id,name:record.fields.Name},action,before,after,amount,updatedAt:new Date().toISOString()});
}
