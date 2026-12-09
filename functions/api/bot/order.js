import { json } from "../../_lib/admin-auth.js";

const TABLE_ID = "tblqCaAc3G8p2XjXO";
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
async function saveProducts(env,records){
  await env.PRODUCT_IMAGES.put("products.json",JSON.stringify(records),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}});
}
export async function onRequest({request,env}){
  if(request.method!=="POST")return json({error:"Method not allowed"},405);
  const supplied=request.headers.get("X-Bot-Publish-Secret");
  const authorized=(env.BOT_PUBLISH_SECRET&&equalSecret(supplied,env.BOT_PUBLISH_SECRET))||(env.ASSISTANT_API_SECRET&&equalSecret(supplied,env.ASSISTANT_API_SECRET));
  if(!authorized)return json({error:"Unauthorized"},401);
  if(!env.PRODUCT_IMAGES)return json({error:"שירות המלאי אינו מוגדר"},503);
  let body;try{const raw=await request.text();if(raw.length>MAX_BODY)return json({error:"ההודעה ארוכה מדי"},413);body=JSON.parse(raw)}catch{return json({error:"JSON לא תקין"},400)}
  const updateId=String(body?.updateId||""),userId=String(body?.userId||""),orderText=String(body?.text||"");
  if(!/^\d{1,20}$/.test(updateId)||!/^\d{1,20}$/.test(userId)||!orderText||orderText.length>8000)return json({error:"פרטי הזמנה לא תקינים"},400);
  const key="telegram-orders/"+userId+"/"+updateId+".json";
  const prior=await env.PRODUCT_IMAGES.get(key);
  if(prior){const saved=await prior.json();return json({...saved,duplicate:true});}
  const parsed=parseOrder(orderText);if(parsed.error)return json({error:parsed.error,format:"שם מוצר × כמות"},400);
  let records;try{records=await readProducts(env)}catch(e){console.error("Order stock read failed",e.message);return json({error:"לא הצלחתי לקרוא את המלאי. לא בוצע עדכון."},502)}
  const resolved=[];
  for(const item of parsed.items){
    const matches=records.filter(r=>norm(r.fields?.Name)===norm(item.name));
    if(matches.length!==1)return json({error:matches.length?"נמצאו כמה מוצרים בשם "+item.name:"המוצר לא נמצא במלאי: "+item.name},409);
    const record=matches[0],stock=record.fields?.Stock;
    if(!Number.isSafeInteger(stock)||stock<0)return json({error:"המלאי של "+item.name+" אינו מוגדר כמספר. לא בוצע עדכון."},409);
    if(stock<item.qty)return json({error:"אין מספיק מלאי עבור "+item.name+". במלאי: "+stock+", בהזמנה: "+item.qty+". לא בוצע עדכון."},409);
    resolved.push({id:record.id,name:record.fields.Name,qty:item.qty,before:stock,after:stock-item.qty});
  }
  const marker={status:"processing",updateId,userId,createdAt:new Date().toISOString()};
  await env.PRODUCT_IMAGES.put(key,JSON.stringify(marker),{httpMetadata:{contentType:"application/json",cacheControl:"no-store"}});
  const applied=[];
  try{
    for(const item of resolved){
      const record=records.find(r=>r.id===item.id);
      if(!record)throw new Error("ProductRecordMissing");
      record.fields={...record.fields,Stock:item.after};
      applied.push(item);
    }
    await saveProducts(env,records);
  }catch(e){
    const failed={success:false,error:"העדכון נכשל לפני השלמת שמירת המלאי. יש לבדוק את המלאי בניהול.",needsReview:true};
    await env.PRODUCT_IMAGES.put(key,JSON.stringify(failed),{httpMetadata:{contentType:"application/json",cacheControl:"no-store"}});
    console.error("Order stock write failed",e.message);
    return json(failed,502);
  }
  const result={success:true,items:resolved.map(({name,qty,before,after})=>({name,qty,before,after})),updatedAt:new Date().toISOString()};
  await env.PRODUCT_IMAGES.put(key,JSON.stringify(result),{httpMetadata:{contentType:"application/json",cacheControl:"no-store"}});
  return json(result);
}