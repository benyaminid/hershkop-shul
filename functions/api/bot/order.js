import { json } from "../../_lib/admin-auth.js";
import { applyInventoryBatch } from "../../_lib/inventory.js";

const MAX_BODY = 12000;

function equalSecret(a,b){
  if(typeof a!=="string"||typeof b!=="string"||!a||a.length!==b.length)return false;
  let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;
}
function norm(s){
  return String(s||"").normalize("NFKC").replace(/[\u200e\u200f\u202a-\u202e]/g,"").replace(/[״״"'׳]/g,"").replace(/\s+/g," ").trim().toLowerCase();
}
function parseOrder(text){
  const lines=String(text||"").split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  const items=new Map();
  for(const raw of lines){
    if(/^(?:\*+\s*)?(?:הזמנת הרש.?שופ|מוצרים:?|סה.?כ:?|\d+(?:\.\d+)?\s*$|הערות?:?)/u.test(raw))continue;
    const line=raw.replace(/^[-*•\s]+/,"").replace(/\*+/g,"").trim();
    const m=line.match(/^(.+?)\s*[×xX✕]\s*(\d+)\b(?:\s*=.*)?$/u);
    if(!m)continue;
    const name=m[1].trim(),qty=Number(m[2]);
    if(!name||!Number.isSafeInteger(qty)||qty<1||qty>100)return {error:"כמות לא תקינה באחת השורות"};
    const key=norm(name),old=items.get(key);
    items.set(key,{name:old?.name||name,qty:(old?.qty||0)+qty});
  }
  if(!items.size)return {error:"לא זיהיתי שורות מוצרים. יש לשלוח כל מוצר בשורה בפורמט: שם מוצר × 1"};
  return {items:[...items.values()]};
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
  const supplied=request.headers.get("X-Bot-Publish-Secret");
  const authorized=(env.BOT_PUBLISH_SECRET&&equalSecret(supplied,env.BOT_PUBLISH_SECRET))||(env.ASSISTANT_API_SECRET&&equalSecret(supplied,env.ASSISTANT_API_SECRET));
  if(!authorized)return json({error:"Unauthorized"},401);
  if(!env.PRODUCT_IMAGES||!env.INVENTORY_DB)return json({error:"שירות המלאי אינו מוגדר"},503);
  let body;try{const raw=await request.text();if(raw.length>MAX_BODY)return json({error:"ההודעה ארוכה מדי"},413);body=JSON.parse(raw)}catch{return json({error:"JSON לא תקין"},400)}
  const updateId=String(body?.updateId||""),userId=String(body?.userId||""),orderText=String(body?.text||"");
  if(!/^\d{1,20}$/.test(updateId)||!/^\d{1,20}$/.test(userId)||!orderText||orderText.length>8000)return json({error:"פרטי הזמנה לא תקינים"},400);
  const key="telegram-orders/"+userId+"/"+updateId+".json";
  const prior=await env.PRODUCT_IMAGES.get(key);
  if(prior){
    const saved=await prior.json();
    if(saved?.success===true)return json({...saved,duplicate:true});
    if(saved?.status!=="processing")return json({...saved,duplicate:true});
  }
  const parsed=parseOrder(orderText);if(parsed.error)return json({error:parsed.error,format:"שם מוצר × כמות"},400);
  let records;try{records=await readProducts(env)}catch(e){console.error("Order catalog read failed",e.message);return json({error:"לא הצלחתי לקרוא את קטלוג המוצרים"},502)}
  const resolved=[];
  for(const item of parsed.items){
    const matches=records.filter(r=>norm(r.fields?.Name)===norm(item.name));
    if(matches.length!==1)return json({error:matches.length?"נמצאו כמה מוצרים בשם "+item.name:"המוצר לא נמצא בקטלוג: "+item.name},409);
    const record=matches[0];
    resolved.push({productId:record.id,name:record.fields.Name,qty:item.qty});
  }
  const marker={status:"processing",updateId,userId,createdAt:new Date().toISOString()};
  await env.PRODUCT_IMAGES.put(key,JSON.stringify(marker),{httpMetadata:{contentType:"application/json",cacheControl:"no-store"}});
  try{
    const applied=await applyInventoryBatch(env,{
      batchId:"telegram-order-"+userId+"-"+updateId,
      operations:resolved.map(item=>({productId:item.productId,action:"decrease",amount:item.qty}))
    });
    if(!applied.ok){
      const failed={success:false,error:"אין מספיק מלאי לאחד או יותר מהמוצרים, או שמוצר אינו מוגדר במלאי.",needsReview:false};
      await env.PRODUCT_IMAGES.put(key,JSON.stringify(failed),{httpMetadata:{contentType:"application/json",cacheControl:"no-store"}});
      return json(failed,409);
    }
    const names=new Map(resolved.map(item=>[item.productId,item.name]));
    const result={success:true,duplicate:applied.duplicate,items:applied.items.map(item=>({name:names.get(item.productId)||item.productId,qty:item.qty,before:item.before,after:item.after})),updatedAt:new Date().toISOString()};
    await env.PRODUCT_IMAGES.put(key,JSON.stringify(result),{httpMetadata:{contentType:"application/json",cacheControl:"no-store"}});
    return json(result);
  }catch(e){
    console.error("Telegram inventory transaction failed",e.message);
    return json({error:"עדכון המלאי לא הושלם. ניתן לשלוח שוב את אותה הודעה בבטחה.",needsReview:true},502);
  }
}
