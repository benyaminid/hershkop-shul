import{json}from "../../_lib/admin-auth.js";
import{principal,emailFor}from "../../_family/google_auth.js";
import{addDerivedPledgeMonths}from "../../_family/pledge_months.js";
import{readDonationsSheetSnapshot}from "../../_family/donations_snapshot.js";
const enc=new TextEncoder();
function b64url(bytes){let s="";for(const b of new Uint8Array(bytes))s+=String.fromCharCode(b);return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"")}
async function sign(secret,message){const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return b64url(await crypto.subtle.sign("HMAC",key,enc.encode(message)))}
function norm(v){return String(v??"").normalize("NFC").trim().replace(/\s+/g," ").toLocaleLowerCase("he")}
function field(row,keys){for(const key of keys){const v=row?.[key];if(v!==undefined&&v!==null&&String(v).trim()!=="")return v}return ""}
function normalizeRows(rows){
 if(!Array.isArray(rows))return [];
 if(!rows.length)return [];
 if(Array.isArray(rows[0])){
  const headers=rows[0].map(value=>String(value??"").trim());
  return rows.slice(1).filter(values=>Array.isArray(values)&&values.some(value=>value!==""&&value!==null&&value!==undefined)).map(values=>{
   const row={};headers.forEach((header,index)=>{if(header)row[header]=values[index]??""});return row;
  });
 }
 return rows.filter(row=>row&&typeof row==="object"&&!Array.isArray(row));
}
function amount(v){if(typeof v==="number")return Number.isFinite(v)?v:0;const n=Number(String(v??"").replace(/[₪,\s]/g,"").replace(/[^א-ת0-9.+-]/g,""));return Number.isFinite(n)?n:0}
function dateText(row,allowCreationFallback=true){const preferred=["date","pledgeDate","dueDate","תאריך","תאריך התחייבות"];const value=field(row,preferred);if(value)return String(value).trim();if(allowCreationFallback){const created=field(row,["createdAt","created_at","timestamp"]);if(created)return String(created).trim()}return ""}
function isChecked(value){const s=norm(value);return value===true||["true","1","כן","כן!","✓","✔","x","yes","true"].includes(s)}
function isGeneralDonation(row){
 const flag=field(row,["generalDonation","isGeneralDonation","general","תרומה כללית"]);
 const category=norm(field(row,["category","קטגוריה"]));
 return isChecked(flag)||["תרומה כללית","כללית","תרומה כללית"].includes(category);
}
export async function onRequest({request,env}){
 const requestStarted=performance.now();
 let timingMark=requestStarted;
 const timings={};
 const mark=name=>{const now=performance.now();timings[name]=Math.round((now-timingMark)*100)/100;timingMark=now};
 let stage="family_auth";
 if(request.method!=="GET")return json({error:"Method not allowed"},405);
 try{
  const p=await principal(request,env);if(!p||!["FAMILY_USER","ADMIN"].includes(p.type))return json({error:"אין הרשאה"},403);
  const email=await emailFor(request,env);if(!email)return json({error:"נדרשת התחברות"},401);
  mark("auth_ms");
  stage="family_database_match";
  const head=await env.FAMILY_DB.prepare(`SELECT u.family_id AS familyId,p.role AS personRole,p.first_name AS firstName,p.last_name AS lastName FROM user_permissions u JOIN persons p ON p.person_id=u.person_id AND p.family_id=u.family_id JOIN families f ON f.family_id=u.family_id WHERE lower(u.google_account_email)=lower(?) AND u.approval_status='APPROVED' AND u.is_active=1 AND ((p.role='HEAD' AND u.can_manage_family=1) OR p.role='SPOUSE') AND p.is_active=1 AND f.is_active=1 AND f.match_status='CONFIRMED' LIMIT 1`).bind(email).first();
  if(!head|| (p.familyId&&p.familyId!==head.familyId))return json({error:"העמוד זמין לראש בית האב או לבת זוגו בלבד"},403);
  mark("family_db_lookup_ms");
  stage="snapshot_read";
  let source=await readDonationsSheetSnapshot(env);
  if(source){
   mark("snapshot_read_ms");
  }else{
    if(!env.DONATIONS_SHEETS_WEBAPP_URL||!env.SHEETS_SYNC_HMAC_SECRET)return json({error:"חיבור Google Sheets עדיין לא הוגדר"},503);
    stage="sheets_signature";
    const timestamp=String(Math.floor(Date.now()/1000)),nonce=b64url(crypto.getRandomValues(new Uint8Array(18))),signature=await sign(env.SHEETS_SYNC_HMAC_SECRET,timestamp+"."+nonce);
    const url=new URL(env.DONATIONS_SHEETS_WEBAPP_URL);url.searchParams.set("ts",timestamp);url.searchParams.set("nonce",nonce);url.searchParams.set("sig",signature);
    mark("signature_ms");
    stage="sheets_fetch";
    const response=await fetch(url.toString(),{method:"GET",redirect:"follow",headers:{"Accept":"application/json"},signal:AbortSignal.timeout(90000),cf:{cacheTtl:0}});
    mark("sheets_response_wait_ms");
    if(!response.ok)throw new Error("SHEETS_FETCH_FAILED_"+response.status);
    stage="sheets_json";
    const bodyText=await response.text();
    timings.sheets_payload_bytes=new TextEncoder().encode(bodyText).length;
    const parseStarted=performance.now();
    source=JSON.parse(bodyText);
    timings.sheets_json_parse_ms=Math.round((performance.now()-parseStarted)*100)/100;
    mark("sheets_body_read_ms");
  
  }
  if(!source||source.ok===false)throw new Error("SHEETS_EXPORT_REJECTED");
  const donationRows=normalizeRows(source.donations),pledgeRows=normalizeRows(source.pledges);
  if(!Array.isArray(source.donations)||!Array.isArray(source.pledges)||!Array.isArray(source.calculations))throw new Error("BAD_SHEETS_PAYLOAD_OR_CALCULATIONS");
  stage="match_family_people";
  const people=await env.FAMILY_DB.prepare("SELECT person_id,family_id,first_name,last_name FROM persons WHERE is_active=1").all();
  mark("people_query_ms");
  const byName=new Map();
  function addName(key,person){if(!key)return;const list=byName.get(key)||[];if(!list.some(x=>x.person_id===person.person_id))list.push(person);byName.set(key,list)}
  for(const person of people.results||[]){
   const first=norm(person.first_name),last=norm(person.last_name);
   addName(norm(first+" "+last),person);addName(norm(last+" "+first),person);
  }
  function matchRows(rows,isPledge=false){const out=[];for(const original of rows){
   const row={...original};
   const name=norm(field(row,["name","fullName","שם מלא","שם"]));
   const rawAmount=field(row,["amount","סכום"]);
   const matches=byName.get(name)||[];
   if(matches.length!==1||matches[0].family_id!==head.familyId)continue;
   row.name=name;row.amount=amount(rawAmount);row.date=dateText(row,!isPledge);
   if(isPledge){row.year=field(row,["year","hebrewYear","שנה","שנה עברית"]);row.parsha=field(row,["parsha","holiday","parasha","פרשה/חג","פרשה","חג"]);row.refreshment=field(row,["refreshment","כיבוד"]);row.notes=field(row,["notes","הערות"])}
   else{row.paymentMethod=field(row,["paymentMethod","payment_method","צורת תשלום"]);row.notes=field(row,["notes","הערות"]);row.isGeneralDonation=isGeneralDonation(row)}
   out.push(row);
  }return out}
  stage="match_calculations";
  const calculations=source.calculations.map(row=>({...row,name:String(row.name||"").trim()}));
  const headFirst=norm(head.firstName),headLast=norm(head.lastName);
  const calcKeys=[norm(headFirst+" "+headLast),norm(headLast+" "+headFirst)];
  const calculation=calculations.find(row=>calcKeys.includes(norm(row.name)));
  if(!calculation)throw new Error("FAMILY_CALCULATION_ROW_NOT_FOUND");
  const rawFamilyDonations=donationRows;
  const donations=matchRows(donationRows);
  const familyPeople=(people.results||[]).filter(person=>person.family_id===head.familyId);
  const familyPending=rawFamilyDonations.flatMap(row=>{
   if(!row.__nameCellError)return [];
   const raw=norm([field(row,["מידע גולמי","מידע","הערות"]),field(row,["באמצעות"]),field(row,["הערות"])].join(" "));
   const candidates=familyPeople.filter(person=>{
    const first=norm(person.first_name),last=norm(person.last_name);
    return first&&last&&(raw.includes(first+" "+last)||raw.includes(last+" "+first));
   });
   if(candidates.length!==1)return [];
   const person=candidates[0];
   return [{...row,name:person.first_name+" "+person.last_name,amount:amount(field(row,["סכום"])),date:dateText(row),pendingAssignment:true,statusLabel:"ממתינה לשיוך למשתמש"}];
  });
  const combinedDonations=[...donations,...familyPending];
  mark("calculations_and_family_mapping_ms");
  stage="derive_pledge_dates";
  const pledgeDateStarted=performance.now();
  const pledges=await addDerivedPledgeMonths(matchRows(pledgeRows,true));
  timings.derive_pledge_dates_ms=Math.round((performance.now()-pledgeDateStarted)*100)/100;
  timings.pledge_rows_received=pledgeRows.length;
  timings.donation_rows_received=donationRows.length;
  timings.pledge_rows_matched=pledges.length;
  timings.donation_rows_matched=combinedDonations.length;
  const donationTotal=Number(calculation.donationTotal)||0;
  const pledgeTotalRaw=Number(calculation.pledgeTotal)||0;
  const balance=Number(calculation.balance)||0;
  const outstandingPledgeTotal=Math.max(0,balance);
  timings.total_server_ms=Math.round((performance.now()-requestStarted)*100)/100;
  console.log("family_donations_timing",JSON.stringify(timings));
  return json({donations:combinedDonations,pledges,summary:{donationTotal,pledgeTotal:outstandingPledgeTotal,pledgeTotalRaw,balance,creditedDonations:donationTotal,isDebt:balance>0},updatedAt:source.generatedAt||new Date().toISOString(),_timings:timings});
 }catch(e){const detail=String(e?.message||e||"Unknown").slice(0,240);timings.total_server_ms=Math.round((performance.now()-requestStarted)*100)/100;console.error("family_donations_failed",JSON.stringify({stage,detail,timings}));return json({error:"לא ניתן לטעון את התרומות וההתחייבויות",diagnostic:{stage,detail,timings}},503)}
}
