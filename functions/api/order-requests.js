import { json, sameOrigin, isAdmin } from "../_lib/admin-auth.js";
import { applyInventoryBatch } from "../_lib/inventory.js";

const PREFIX="product-requests/";
function validId(id){return typeof id==="string"&&/^[A-Za-z0-9_-]{8,80}$/.test(id)}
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
async function save(env,id,data){
 await env.PRODUCT_IMAGES.put(PREFIX+id,JSON.stringify(data),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}});
}
async function load(env,id){
 const obj=await env.PRODUCT_IMAGES.get(PREFIX+id);return obj?JSON.parse(await obj.text()):null;
}
async function all(env){
 const listed=await env.PRODUCT_IMAGES.list({prefix:PREFIX,limit:1000});
 const rows=await Promise.all(listed.objects.map(async o=>{try{return await load(env,o.key.slice(PREFIX.length))}catch{return null}}));
 return rows.filter(Boolean).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
}
function norm(s){return String(s||"").normalize("NFKC").replace(/[\u200e\u200f\u202a-\u202e]/g,"").replace(/[״"'׳]/g,"").replace(/\s+/g," ").trim().toLowerCase()}
export async function onRequest({request,env}){
 if(!env.PRODUCT_IMAGES)return json({error:"אחסון הבקשות אינו מוגדר"},503);
 if(request.method==="POST"){
  if(!sameOrigin(request))return json({error:"Request rejected"},403);
  let body;try{body=await request.json()}catch{return json({error:"בקשה לא תקינה"},400)}
  const id=String(body?.id||"");
  if(!validId(id))return json({error:"מזהה בקשה לא תקין"},400);
  const items=body?.items;
  if(!Array.isArray(items)||!items.length||items.length>40)return json({error:"רשימת המוצרים אינה תקינה"},400);
  const clean=[];
  for(const item of items){
   const productId=String(item?.productId??"");
   const name=String(item?.name||"").trim();
   const qty=Number(item?.qty);
   const price=Number(item?.price);
   if(!productId||productId.length>100||!name||name.length>120||!Number.isSafeInteger(qty)||qty<1||qty>100||!Number.isFinite(price)||price<0||price>100000)return json({error:"פרטי מוצר אינם תקינים"},400);
   clean.push({productId,name,qty,price,status:"pending"});
  }
  const existing=await load(env,id);if(existing)return json({success:true,duplicate:true});
  let discount=0;
  try{const settings=await env.PRODUCT_IMAGES.get("global-discount.json");if(settings){const parsed=await settings.json();discount=Number.isInteger(parsed.discount)&&parsed.discount>=0&&parsed.discount<=99?parsed.discount:0;var minProductPrice=Number.isFinite(parsed.minProductPrice)&&parsed.minProductPrice>=0?parsed.minProductPrice:0}}catch{return json({error:"לא ניתן לאמת את הגדרת ההנחה"},502)}
  let catalog;try{const object=await env.PRODUCT_IMAGES.get("products.json");if(!object)throw new Error("ProductsMissing");catalog=JSON.parse(await object.text());if(!Array.isArray(catalog))throw new Error("ProductsInvalid")}catch{return json({error:"לא ניתן לאמת את מחירי המוצרים"},502)}
  for(const item of clean){let matches=catalog.filter(record=>String(record.fields?.["Legacy ID"]??record.id)===item.productId);if(!matches.length)matches=catalog.filter(record=>String(record.fields?.Name||"").trim().toLowerCase()===item.name.trim().toLowerCase());if(matches.length!==1)return json({error:"לא ניתן לאמת מוצר בהזמנה"},409);const original=Number(matches[0].fields?.Price);if(!Number.isFinite(original)||original<0)return json({error:"מחיר מוצר לא תקין"},409);item.originalPrice=original;item.discountMinProductPrice=minProductPrice;item.discountPercent=original>=minProductPrice?discount:0;item.price=Math.round(original*(100-item.discountPercent))/100}
  const requestData={id,createdAt:new Date().toISOString(),customerName:String(body.name||"").trim().slice(0,100),notes:String(body.notes||"").trim().slice(0,1000),discountPercent:discount,discountMinProductPrice:minProductPrice,total:Math.floor(clean.reduce((s,x)=>s+x.qty*x.price,0)),unroundedTotal:clean.reduce((s,x)=>s+x.qty*x.price,0),originalTotal:clean.reduce((s,x)=>s+x.qty*x.originalPrice,0),items:clean,status:"pending"};
  await save(env,id,requestData);
  return json({success:true,id});
 }
 if(request.method==="GET"){
  if(!(await isAdmin(request,env)))return json({error:"נדרשת התחברות"},401);
  try{return json({requests:await all(env)})}catch(e){console.error("Requests list failed",e.message);return json({error:"לא ניתן לטעון בקשות"},502)}
 }
 if(request.method==="PATCH"){
  if(!(await isAdmin(request,env)))return json({error:"נדרשת התחברות"},401);
  if(!sameOrigin(request))return json({error:"Request rejected"},403);
  let body;try{body=await request.json()}catch{return json({error:"בקשה לא תקינה"},400)}
  const id=String(body?.id||""),index=Number(body?.index),action=String(body?.action||"approve");
  if(!validId(id)||!Number.isSafeInteger(index)||index<0||!["approve","cancel"].includes(action))return json({error:"פרטי הבקשה אינם תקינים"},400);
  let data;try{data=await load(env,id)}catch{return json({error:"לא ניתן לקרוא את הבקשה"},502)}
  if(!data||!data.items[index])return json({error:"הבקשה או המוצר לא נמצאו"},404);
  const item=data.items[index];
  if(action==="cancel"){
   if(item.status==="cancelled")return json({success:true,duplicate:true,request:data});
   if(item.status!=="pending")return json({error:item.status==="approved"?"לא ניתן לבטל מוצר שכבר אושר":"הפעולה כבר מתבצעת. רענן ונסה שוב."},409);
   item.status="cancelled";item.cancelledAt=new Date().toISOString();
   data.status=data.items.every(x=>["approved","cancelled"].includes(x.status))?"completed":"pending";
   await save(env,id,data);
   return json({success:true,cancelled:true,request:data});
  }
  if(item.status==="approved")return json({success:true,duplicate:true,request:data});
  if(item.status!=="pending"&&item.status!=="processing")return json({error:"סטטוס מוצר לא תקין"},409);
  if(item.status==="pending"){
   item.status="processing";item.processingAt=new Date().toISOString();await save(env,id,data);
  }
  try{
   const records=await readProducts(env);
   let matches=records.filter(r=>String(r.fields?.["Legacy ID"]??r.id)===item.productId);
   if(!matches.length)matches=records.filter(r=>norm(r.fields?.Name)===norm(item.name));
   if(matches.length!==1){
    item.status="pending";delete item.processingAt;await save(env,id,data);
    return json({error:matches.length?"נמצאו כמה מוצרים תואמים":"המוצר לא נמצא במלאי"},409);
   }
   const record=matches[0];
   const applied=await applyInventoryBatch(env,{
    batchId:"request-approve-"+id+"-"+index,
    operations:[{productId:record.id,action:"decrease",amount:item.qty}]
   });
   if(!applied.ok){
    item.status="pending";delete item.processingAt;await save(env,id,data);
    return json({error:applied.reason==="idempotency_conflict"?"מזהה פעולת המלאי כבר שימש לפעולה אחרת":"אין מספיק מלאי או שהמוצר אינו מוגדר במערכת המלאי"},409);
   }
   const stock=applied.items[0];
   item.status="approved";item.approvedAt=new Date().toISOString();item.stockBefore=stock.before;item.stockAfter=stock.after;item.productRecordId=record.id;
   data.status=data.items.every(x=>x.status==="approved")?"completed":"pending";
   await save(env,id,data);
   return json({success:true,duplicate:applied.duplicate,request:data,updated:{name:record.fields.Name,qty:item.qty,before:stock.before,after:stock.after}});
  }catch(e){
   console.error("Request approval failed",e.message);
   return json({error:"עדכון המלאי לא הושלם. אפשר לרענן ולנסות שוב בבטחה."},502);
  }
 }
 return json({error:"Method not allowed"},405);
}
