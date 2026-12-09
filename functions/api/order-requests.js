import { json, sameOrigin, isAdmin } from "../_lib/admin-auth.js";

const PREFIX="product-requests/";
const TABLE_ID="tblqCaAc3G8p2XjXO";
function validId(id){return typeof id==="string"&&/^[A-Za-z0-9_-]{8,80}$/.test(id)}
async function readRecords(env){
 const records=[];let offset="";
 do{
  const u=new URL("https://api.airtable.com/v0/"+env.AIRTABLE_BASE_ID+"/"+TABLE_ID);
  u.searchParams.set("pageSize","100");if(offset)u.searchParams.set("offset",offset);
  const r=await fetch(u,{headers:{Authorization:"Bearer "+env.AIRTABLE_WRITE_TOKEN}});
  if(!r.ok)throw new Error("AirtableRead"+r.status);
  const d=await r.json();records.push(...(d.records||[]));offset=d.offset||"";
 }while(offset);
 return records;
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
  const requestData={id,createdAt:new Date().toISOString(),customerName:String(body.name||"").trim().slice(0,100),notes:String(body.notes||"").trim().slice(0,1000),total:clean.reduce((s,x)=>s+x.qty*x.price,0),items:clean,status:"pending"};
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
  if(item.status==="processing")return json({error:"הפעולה כבר מתבצעת. רענן בעוד רגע."},409);
  if(item.status!=="pending")return json({error:"סטטוס מוצר לא תקין"},409);
  item.status="processing";item.processingAt=new Date().toISOString();await save(env,id,data);
  let stockApplied=false;
  try{
   const records=await readRecords(env);
   let matches=records.filter(r=>String(r.fields?.["Legacy ID"]??r.id)===item.productId);
   if(!matches.length)matches=records.filter(r=>norm(r.fields?.Name)===norm(item.name));
   if(matches.length!==1){item.status="pending";delete item.processingAt;await save(env,id,data);return json({error:matches.length?"נמצאו כמה מוצרים תואמים":"המוצר לא נמצא במלאי"},409)}
   const record=matches[0],before=record.fields?.Stock;
   if(!Number.isSafeInteger(before)||before<0){item.status="pending";delete item.processingAt;await save(env,id,data);return json({error:"המלאי אינו מוגדר כמספר תקין"},409)}
   if(before<item.qty){item.status="pending";delete item.processingAt;await save(env,id,data);return json({error:"אין מספיק מלאי. זמין: "+before+", מבוקש: "+item.qty},409)}
   const after=before-item.qty;
   const u="https://api.airtable.com/v0/"+env.AIRTABLE_BASE_ID+"/"+TABLE_ID+"/"+encodeURIComponent(record.id);
   const r=await fetch(u,{method:"PATCH",headers:{Authorization:"Bearer "+env.AIRTABLE_WRITE_TOKEN,"Content-Type":"application/json"},body:JSON.stringify({fields:{Stock:after}})});
   if(!r.ok)throw new Error("AirtableWrite"+r.status);
   stockApplied=true;
   item.status="approved";item.approvedAt=new Date().toISOString();item.stockBefore=before;item.stockAfter=after;item.productRecordId=record.id;
   data.status=data.items.every(x=>x.status==="approved")?"completed":"pending";
   await save(env,id,data);
   return json({success:true,request:data,updated:{name:record.fields.Name,qty:item.qty,before,after}});
  }catch(e){
   console.error("Request approval failed",e.message);
   if(!stockApplied){item.status="pending";delete item.processingAt;await save(env,id,data);}
   return json({error:stockApplied?"המלאי הופחת אך לא ניתן לשמור את סטטוס האישור. הבקשה סומנה בטיפול כדי למנוע הפחתה כפולה; יש לבדוק את המלאי.":"עדכון המלאי נכשל. הבקשה נשארה ממתינה."},502);
  }
 }
 return json({error:"Method not allowed"},405);
}
