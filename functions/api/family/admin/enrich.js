import{json,sameOrigin}from"../../../_lib/admin-auth.js";
import{principal,sessionIdFor}from"../../../_family/google_auth.js";
import{writeFamilyBatch}from"../../../_family/d1_writer.js";
const clean=v=>String(v??"").trim();
const norm=v=>clean(v).replace(/^הרב\s+/,"").replace(/[׳״'"\`]/g,"").replace(/\s+/g," ").replace(/^אהרון$/,"אהרן").toLocaleLowerCase("he");
const tribe=v=>({"כהן":"COHEN","לוי":"LEVI","ישראל":"ISRAEL"}[clean(v)]||null);
const phone=v=>{let s=clean(v).replace(/\.0$/,"");const digits=(s.match(/\d/g)||[]).length;if(digits===9&&/^5/.test(s))s="0"+s;return /^[+0-9().\s-]+$/.test(s)&&(s.match(/\d/g)||[]).length>=7&&(s.match(/\d/g)||[]).length<=15?s:null};
async function stablePersonId(value){const bytes=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))).slice(0,16);bytes[6]=(bytes[6]&15)|80;bytes[8]=(bytes[8]&63)|128;const h=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");return h.slice(0,8)+"-"+h.slice(8,12)+"-"+h.slice(12,16)+"-"+h.slice(16,20)+"-"+h.slice(20)}
function parseChildList(raw){
 const out=[],bad=[];
 for(const part of clean(raw).split(",").map(x=>x.trim()).filter(Boolean)){
  const stripped=part.replace(/^הבחור\s*/,"").trim(),tokens=stripped.split(/\s+/).filter(Boolean);
  if(!stripped||tokens.length<2){bad.push(part);continue}
  out.push({firstName:tokens.slice(0,-1).join(" "),lastName:tokens.at(-1)});
 }
 return{children:out,bad};
}
async function buildPlan(env,rows){
 if(!Array.isArray(rows)||rows.length>500)throw Object.assign(new Error("קובץ לא תקין"),{status:400});
 const [heads,people]=await Promise.all([
  env.FAMILY_DB.prepare("SELECT f.family_id,f.family_name,f.match_status,p.person_id,p.first_name,p.last_name,p.nickname,p.phone_number,p.tribal_status,p.version FROM families f JOIN persons p ON p.family_id=f.family_id AND p.role='HEAD' AND p.is_active=1 WHERE f.is_active=1 AND f.match_status='CONFIRMED'").all(),
  env.FAMILY_DB.prepare("SELECT person_id,family_id,role,child_index,first_name,last_name,gender,tribal_status,version FROM persons WHERE is_active=1").all()
 ]);
 const headRows=heads.results||[],allPeople=people.results||[],byFamily=new Map();
 for(const p of allPeople){if(!byFamily.has(p.family_id))byFamily.set(p.family_id,[]);byFamily.get(p.family_id).push(p)}
 const operations=[],matched=[],uncertain=[],excluded=[],seenRows=new Set(),processedFamilies=new Set();
 for(const r of rows){
  const id=clean(r["מזהה יחודי"]),first=clean(r["שם פרטי"]),last=clean(r["שם משפחה"]),status=clean(r["סטטוס"]),guest=clean(r["אורח? קשור ל"]),childrenRaw=clean(r["ילדים"]),display=[first,last].filter(Boolean).join(" ");
  if(status==="זמני"||guest||/הגיס של הרב/.test(display)||/למחוק\s*-\s*הגיס/.test(display)){excluded.push({name:display||clean(r["שם משפחה שם פרטי"]),reason:status==="זמני"?"סטטוס זמני":guest?"רשומת אורח/קשור ל":"רשומה שסומנה למחיקה"});continue}
  if(id===""&&norm(first)==="מנחם מנדל"&&norm(last)==="שקלי"&&!childrenRaw){excluded.push({name:display,reason:"כפילות ריקה; נבחרה הרשומה המלאה 100134"});continue}
  const rowKey=id+"|"+norm(first)+"|"+norm(last);
  if(seenRows.has(rowKey)){excluded.push({name:display,reason:"כפילות זהה בקובץ"});continue}seenRows.add(rowKey);
  if(!first||!last){if(childrenRaw||clean(r["נייד"])||clean(r["כינוי"])||tribe(r["מעמד"]))uncertain.push({name:display||clean(r["שם משפחה שם פרטי"]),reason:"חסר שם פרטי או שם משפחה"});continue}
  let candidates=headRows.filter(h=>norm(h.first_name)===norm(first)&&norm(h.family_name)===norm(last));
  if(id==="100134")candidates=headRows.filter(h=>norm(h.first_name)==="מנחם מנדל"&&norm(h.family_name)==="שקלי");
  if(!candidates.length&&norm(first)==="דודי"&&norm(last)==="זהבי")candidates=headRows.filter(h=>norm(h.family_name)==="זהבי"&&norm(h.nickname)==="דודי");
  if(!candidates.length){uncertain.push({name:display,reason:"לא נמצאה התאמה חד-משמעית לראש בית אב קיים"});continue}
  if(candidates.length!==1){uncertain.push({name:display,reason:"נמצאו כמה ראשי בתי אב אפשריים",candidates:candidates.map(h=>h.first_name+" "+h.family_name)});continue}
  const head=candidates[0];
  if(processedFamilies.has(head.family_id)){uncertain.push({name:display,reason:"נמצאו כמה רשומות מקור לאותה משפחה"});continue}
  processedFamilies.add(head.family_id);
  const familyPeople=byFamily.get(head.family_id)||[],opsForFamily=[];
  const update={person_id:head.person_id,family_id:head.family_id,expected_version:Number(head.version)};
  const mobile=phone(r["נייד"]),nickname=clean(r["כינוי"]),tribal=tribe(r["מעמד"]);
  if(mobile&&mobile!==head.phone_number)update.phone_number=mobile;
  if(nickname&&nickname!==head.nickname)update.nickname=nickname;
  if(tribal&&tribal!==head.tribal_status)update.tribal_status=tribal;
  if(Object.keys(update).length>3)opsForFamily.push({table:"persons",action:"UPDATE",payload:update});
  const parsed=parseChildList(childrenRaw);
  if(parsed.bad.length)uncertain.push({name:display,reason:"לא ניתן לפענח חלק משמות הילדים",details:parsed.bad});
  const currentChildren=familyPeople.filter(p=>p.role==="CHILD"),plannedChildren=new Set(currentChildren.map(p=>norm(p.first_name)+"|"+norm(p.last_name)));
  let nextIndex=Math.max(0,...currentChildren.map(p=>Number(p.child_index)||0));
  for(const child of parsed.children){
   const childKey=norm(child.firstName)+"|"+norm(child.lastName);
   if(plannedChildren.has(childKey))continue;
   if(/[^\u0590-\u05FF\s\-']/u.test(child.firstName+" "+child.lastName)){uncertain.push({name:display,reason:"שם ילד חדש כולל תווים לא צפויים",details:[child.firstName+" "+child.lastName]});continue}
   const similar=currentChildren.find(p=>norm(p.last_name)===norm(child.lastName)&&norm(p.first_name).includes(norm(child.firstName).slice(0,3)));
   if(similar){uncertain.push({name:display,reason:"שם ילד דומה לרשומה קיימת אך אינו זהה",details:[child.firstName+" "+child.lastName,"קיים: "+similar.first_name+" "+similar.last_name]});continue}
   if(nextIndex>=9){uncertain.push({name:display,reason:"יותר מ-9 ילדים במשפחה; לא ניתן להוסיף את כולם",details:[child.firstName+" "+child.lastName]});continue}
   nextIndex++;plannedChildren.add(childKey);
   opsForFamily.push({table:"persons",action:"INSERT",payload:{person_id:await stablePersonId(head.family_id+"|"+childKey),family_id:head.family_id,role:"CHILD",child_index:nextIndex,first_name:child.firstName,last_name:child.lastName,nickname:null,phone_number:null,gender:"UNKNOWN",tribal_status:"UNKNOWN",publish_birthday:0,is_active:1}});
  }
  if(opsForFamily.length)operations.push(...opsForFamily);
  matched.push({source:display,family:head.first_name+" "+head.family_name,updates:opsForFamily.filter(x=>x.action==="UPDATE").length,childrenToAdd:opsForFamily.filter(x=>x.action==="INSERT").length});
 }
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(operations)));
 const token=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
 return{operations,token,matched,uncertain,excluded};
}
export async function onRequest({request,env}){
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(!sameOrigin(request))return json({error:"בקשה לא מורשית"},403);
 const actor=await principal(request,env);if(!actor)return json({error:"נדרשת התחברות"},401);if(actor.type!=="ADMIN")return json({error:"אין הרשאה"},403);
 let body;try{body=await request.json()}catch{return json({error:"קובץ לא תקין"},400)}
 try{
  const plan=await buildPlan(env,body.rows);
  if(body.action==="preview")return json({ok:true,token:plan.token,matched:plan.matched,uncertain:plan.uncertain,excluded:plan.excluded,operations:plan.operations.length,updates:plan.operations.filter(x=>x.action==="UPDATE").length,children:plan.operations.filter(x=>x.action==="INSERT").length});
  if(body.action!=="apply")return json({error:"פעולה לא מוכרת"},400);
  if(typeof body.token!=="string"||body.token!==plan.token)return json({error:"הנתונים או גרסאות הרשומות השתנו מאז התצוגה המקדימה. בצע בדיקה מחדש."},409);
  if(plan.uncertain.length)return json({error:"קיימות התאמות שדורשות בדיקה. לא בוצע ייבוא.",uncertain:plan.uncertain},409);
  if(!plan.operations.length)return json({ok:true,changed:0,matched:plan.matched.length});
  if(plan.operations.length>100)return json({error:"הייבוא כולל יותר מ-100 פעולות. יש לפצל את הייבוא כדי לשמור על אטומיות."},413);
  const result=await writeFamilyBatch({db:env.FAMILY_DB,sessionId:await sessionIdFor(request),input:{batch_id:crypto.randomUUID(),idempotency_key:crypto.randomUUID(),source_sheet:"COMMUNITY_CSV_ENRICHMENT",change_source:"ADMIN",operations:plan.operations}});
  return json({ok:true,changed:result.changed_fields,operations:plan.operations.length,matched:plan.matched.length,childrenAdded:plan.operations.filter(x=>x.action==="INSERT").length,batchId:result.batch_id});
 }catch(e){console.error("Community CSV enrichment failed",e?.code||e?.message||"Unknown");return json({error:e?.message||"לא ניתן לבצע את הייבוא",code:e?.code||"ENRICHMENT_FAILED"},e?.status||503)}
}