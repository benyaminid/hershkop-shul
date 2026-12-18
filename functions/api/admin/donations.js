import{json,isAdmin}from "../../_lib/admin-auth.js";
import{addDerivedPledgeMonths}from "../../_family/pledge_months.js";
import{readDonationsSheetSnapshot}from "../../_family/donations_snapshot.js";
const enc=new TextEncoder();
function b64url(bytes){let s="";for(const b of new Uint8Array(bytes))s+=String.fromCharCode(b);return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"")}
async function sign(secret,message){const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return b64url(await crypto.subtle.sign("HMAC",key,enc.encode(message)))}
function amount(v){if(typeof v==="number")return Number.isFinite(v)?v:0;const n=Number(String(v??"").replace(/[₪,\s]/g,"").replace(/[^0-9.+-]/g,""));return Number.isFinite(n)?n:0}
function first(row,keys){for(const key of keys){const value=row?.[key];if(value!==undefined&&value!==null&&String(value).trim()!=="")return value}return ""}
function normalizeRows(rows){
 if(!Array.isArray(rows)||!rows.length)return [];
 if(Array.isArray(rows[0])){
  const headers=rows[0].map(value=>String(value??"").trim());
  return rows.slice(1).filter(values=>Array.isArray(values)&&values.some(value=>value!==""&&value!==null&&value!==undefined)).map(values=>{
   const row={};headers.forEach((header,index)=>{if(header)row[header]=values[index]??""});return row;
  });
 }
 return rows.filter(row=>row&&typeof row==="object"&&!Array.isArray(row));
}
function normalizePhone(value){let digits=String(value??"").replace(/\D/g,"");if(digits.startsWith("972"))digits="0"+digits.slice(3);return digits}
function normalizeStandingOrderProgress(value){
 const raw=String(value??"").trim();
 // Google Sheets can auto-convert values such as 1/5 into a date.
 // Apps Script exports those dates as dd.MM.yyyy; recover the original M/D progress.
 let match=raw.match(/^(\\d{1,2})\\.(\\d{1,2})\\.\\d{4}$/);
 if(match){const day=Number(match[1]),month=Number(match[2]);if(month>=1&&month<=12&&day>=1&&day<=31)return month+"/"+day;}
 match=raw.match(/^(\\d{4})-(\\d{1,2})-(\\d{1,2})$/);
 if(match){const month=Number(match[2]),day=Number(match[3]);if(month>=1&&month<=12&&day>=1&&day<=31)return month+"/"+day;}
 return raw;
}
function cleanStandingOrders(rows,existing){
 const pool=[...existing],used=new Set();
 return normalizeRows(rows).map((row,index)=>{
  const customerName=String(first(row,["customerName","customer_name","שם לקוח","שם מלא","שם"])).trim();
  const phone=String(first(row,["phone","phone_number","טלפון","נייד"])).trim();
  const email=String(first(row,["email","אימייל","דוא״ל","דואר אלקטרוני"])).trim();
  const rawAmount=first(row,["amount","amount_ils","סכום עסקה","סכום"]);
  const rawProgress=normalizeStandingOrderProgress(first(row,["paymentProgress","payment_progress","מספר ריצות","התקדמות","מספר תשלומים"]));
  const phoneKey=normalizePhone(phone),nameKey=customerName.normalize("NFC").toLocaleLowerCase("he");
  let match=pool.find(x=>!used.has(x.id)&&phoneKey&&normalizePhone(x.phone)===phoneKey&&nameKey&&String(x.customerName||"").normalize("NFC").toLocaleLowerCase("he")===nameKey&&rawAmount!==""&&Number(x.amount)===amount(rawAmount));
  if(!match)match=pool.find(x=>!used.has(x.id)&&phoneKey&&normalizePhone(x.phone)===phoneKey&&nameKey&&String(x.customerName||"").normalize("NFC").toLocaleLowerCase("he")===nameKey);
  if(!match)match=pool.find(x=>!used.has(x.id)&&phoneKey&&normalizePhone(x.phone)===phoneKey);
  if(match)used.add(match.id);
  const validProgress=/^(?:\d+\s*\/\s*\d+|ללא\s+הגבלה)$/i.test(rawProgress);
  const progress=validProgress?rawProgress:(match?.paymentProgress||rawProgress);
  const value=rawAmount!==""?amount(rawAmount):(Number(match?.amount)||0);
  return {id:match?.id||"sheet-"+(index+1),personId:match?.personId||null,familyId:match?.familyId||null,
   personName:match?.personName||customerName||"איש קשר",familyName:match?.familyName||"",
   customerName:customerName||match?.customerName||"",phone:phone||match?.phone||"",email:email||match?.email||"",
   paymentProgress:progress,amount:value,sourceRow:index+2};
 });
}
function isChecked(value){const s=String(value??"").normalize("NFC").trim().toLocaleLowerCase("he");return value===true||["true","1","כן","✓","✔","x","yes"].includes(s)}
function isGeneralDonation(row){
 const flag=first(row,["generalDonation","isGeneralDonation","general","תרומה כללית"]);
 const category=String(first(row,["category","קטגוריה"])).normalize("NFC").trim().toLocaleLowerCase("he");
 return isChecked(flag)||["תרומה כללית","כללית"].includes(category);
}
function cleanRows(rows,isPledge=false){
 return normalizeRows(rows).map((row,index)=>{
  const name=first(row,["name","fullName","person","שם מלא","שם"]);
  const rawAmount=first(row,["amount","sum","value","סכום"]);
  const date=first(row,["date","createdAt","created_at","timestamp","תאריך","תאריך תרומה","תאריך התחייבות"]);
  const year=first(row,["year","hebrewYear","שנה","שנה עברית"]);
  const parsha=first(row,["parsha","holiday","parasha","פרשה/חג","פרשה","חג"]);
  return {...row,name:String(name||""),amount:amount(rawAmount),date:String(date||"").trim(),
   ...(isPledge?{year,parsha}:{}),
   _adminRowId:String(row.id??row.rowId??index),
   _displayName:String(name||"לא צוין"),
   _displayAmount:amount(rawAmount),
   _displayDate:String(date||"").trim()
  };
 });
}
export async function onRequest({request,env}){
 let stage="admin_auth";
 if(request.method!=="GET")return json({error:"Method not allowed"},405);
 if(!await isAdmin(request,env))return json({error:"נדרשת הרשאת מנהל"},403);
 try{
  stage="snapshot_read";
  let source=await readDonationsSheetSnapshot(env);
  if(!source){
    stage="sheets_config";
    if(!env.DONATIONS_SHEETS_WEBAPP_URL||!env.SHEETS_SYNC_HMAC_SECRET)return json({error:"חיבור Google Sheets עדיין לא הוגדר"},503);
    const timestamp=String(Math.floor(Date.now()/1000)),nonce=b64url(crypto.getRandomValues(new Uint8Array(18))),signature=await sign(env.SHEETS_SYNC_HMAC_SECRET,timestamp+"."+nonce);
    const url=new URL(env.DONATIONS_SHEETS_WEBAPP_URL);url.searchParams.set("ts",timestamp);url.searchParams.set("nonce",nonce);url.searchParams.set("sig",signature);
    stage="sheets_fetch";
    const response=await fetch(url.toString(),{method:"GET",redirect:"follow",headers:{"Accept":"application/json"},signal:AbortSignal.timeout(90000),cf:{cacheTtl:0}});
    if(!response.ok){const finalUrl=new URL(response.url);throw new Error("SHEETS_FETCH_FAILED HTTP "+response.status+" "+response.statusText+" content-type="+(response.headers.get("content-type")||"unknown")+" url="+finalUrl.origin+finalUrl.pathname)}
    stage="sheets_json";
    const responseText=await response.text();
    source=undefined;
    try{
     source=JSON.parse(responseText);
    }catch(parseError){
     const contentType=response.headers.get("content-type")||"unknown";
     const finalUrl=new URL(response.url);
     const safeUrl=finalUrl.origin+finalUrl.pathname;
     const preview=responseText.replace(/<script[\s\S]*?<\/script>/gi," ").replace(/<style[\s\S]*?<\/style>/gi," ").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim().slice(0,180);
     throw new Error("SHEETS_NON_JSON_RESPONSE content-type="+contentType+" url="+safeUrl+" body="+preview);
    }
    if(!source||source.ok===false||!Array.isArray(source.donations)||!Array.isArray(source.pledges)||!Array.isArray(source.calculations))throw new Error("BAD_SHEETS_PAYLOAD_OR_CALCULATIONS");
  
  }
  stage="normalize_sheets";
  const donations=cleanRows(source.donations,false).map(row=>({...row,isGeneralDonation:isGeneralDonation(row)}));
  stage="derive_pledge_dates";
  const pledges=await addDerivedPledgeMonths(cleanRows(source.pledges,true));
  stage="normalize_standing_orders";
  if(!Array.isArray(source.standingOrders))throw new Error("MISSING_STANDING_ORDERS_IN_SHEETS");
  const standingOrdersFromSheet=true;
  const standingOrders=cleanStandingOrders(source.standingOrders,[]);
  const calculations=(source.calculations||[]).map(row=>({...row,name:String(row.name||"").trim(),pledgeTotal:amount(row.pledgeTotal),donationTotal:amount(row.donationTotal),balance:amount(row.balance)})).filter(row=>row.name);
  const donationNameIssues=donations.filter(row=>row.__nameCellError).map(row=>({...row,_displayName:row.__nameCellDisplay||row._displayName}));

  stage="build_response";
  const donationTotal=calculations.reduce((s,x)=>s+x.donationTotal,0);
  const pledgeTotalRaw=calculations.reduce((s,x)=>s+x.pledgeTotal,0);
  const outstandingPledgeTotal=calculations.reduce((s,x)=>s+Math.max(0,x.balance),0);
  const balance=calculations.reduce((s,x)=>s+x.balance,0);
  return json({donations,pledges,standingOrders,calculations,donationNameIssues,standingOrdersFromSheet,summary:{donationCount:donations.length,pledgeCount:pledges.length,standingOrderCount:standingOrders.length,donationTotal,pledgeTotal:outstandingPledgeTotal,pledgeTotalRaw,creditedDonations:donationTotal,balance,isDebt:balance>0},updatedAt:source.generatedAt||new Date().toISOString()});
 }catch(e){const detail=String(e?.message||e||"Unknown").slice(0,240);console.error("Admin donations load failed",stage,detail);return json({error:"לא ניתן לטעון את כלל התרומות וההתחייבויות",diagnostic:{stage,detail}},503)}
}
