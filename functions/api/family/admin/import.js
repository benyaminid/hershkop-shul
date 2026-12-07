import{json,sameOrigin}from "../../../_lib/admin-auth.js";
import{principal,sessionIdFor}from "../../../_family/google_auth.js";
import{writeFamilyBatch}from "../../../_family/d1_writer.js";
import{rebuildEventOccurrences}from "../../../_family/event_generation.js";
const SOURCE="תגובות לטופס 1";
const clean=v=>typeof v==="string"?v.trim():"";
const emailOK=v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const dateOK=v=>{if(v==null||v==="")return null;if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))throw Error("INVALID_DATE");const d=new Date(v+"T00:00:00Z");if(Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==v)throw Error("INVALID_DATE");return v};
const tribal=v=>({"כהן":"COHEN","לוי":"LEVI","ישראל":"ISRAEL"}[clean(v)]||"UNKNOWN");
const gender=v=>({"זכר":"M","נקבה":"F"}[clean(v)]||"UNKNOWN");
const ts=v=>{const s=clean(v);if(!s)return null;const d=new Date(s);return Number.isNaN(d.getTime())?null:d.toISOString()};
function validateRow(r){
 if(!r||!Number.isInteger(r.sourceRow)||r.sourceRow<2||r.sourceRow>71)throw Error("INVALID_SOURCE_ROW");
 const first=clean(r.firstName),last=clean(r.lastName);
 if(!first||!last||first.length>150||last.length>150)throw Error("MISSING_NAME");
 const email=clean(r.email).toLowerCase();
 if(email&&email.length>254)throw Error("INVALID_EMAIL");
 if(!Array.isArray(r.children)||r.children.length>9)throw Error("INVALID_CHILDREN");
 return {...r,firstName:first,lastName:last,nickname:clean(r.nickname).slice(0,100),spouseName:clean(r.spouseName).slice(0,150),email:emailOK(email)?email:null,birthDate:dateOK(r.birthDate),sourceTimestamp:ts(r.sourceTimestamp),tribalStatus:tribal(r.tribalStatus),children:r.children.map(c=>({name:clean(c?.name).slice(0,150),birthDate:dateOK(c?.birthDate),gender:gender(c?.gender)})).filter(c=>c.name),fatherName:clean(r.fatherName).slice(0,200),fatherDate:dateOK(r.fatherDate),motherName:clean(r.motherName).slice(0,200),motherDate:dateOK(r.motherDate)};
}
function latestRows(rows){
 const byEmail=new Map(),invalid=[];
 for(const r of rows){if(!r.email){invalid.push(r);continue;}const old=byEmail.get(r.email);if(!old||((Date.parse(r.sourceTimestamp||"")||0)>(Date.parse(old.sourceTimestamp||"")||0))||((r.sourceTimestamp||"")===(old.sourceTimestamp||"")&&r.sourceRow>old.sourceRow))byEmail.set(r.email,r);}
 return [...byEmail.values(),...invalid].sort((a,b)=>a.sourceRow-b.sourceRow);
}
function person(id,familyId,role,first,last,genderValue,tribalStatus,nickname=null,childIndex=null){
 return {table:"persons",action:"INSERT",payload:{person_id:id,family_id:familyId,role,child_index:childIndex,first_name:first,last_name:last,nickname,gender:genderValue,tribal_status:tribalStatus,publish_birthday:1,is_active:1}};
}
function birth(id,familyId,date){
 return {table:"person_birth_dates",action:"INSERT",payload:{person_id:id,family_id:familyId,birth_gregorian_date:date,date_origin:"FROM_GREGORIAN",born_after_sunset:"UNKNOWN",date_status:"NEEDS_REVIEW"}};
}
export async function onRequest({request,env}){
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(!sameOrigin(request))return json({error:"בקשה לא מורשית"},403);
 const actor=await principal(request,env);if(!actor)return json({error:"נדרשת התחברות"},401);if(actor.type!=="ADMIN")return json({error:"אין הרשאה"},403);
 let body;try{body=await request.json()}catch{return json({error:"קובץ או נתונים לא תקינים"},400)}
 if(!Array.isArray(body.rows)||body.rows.length<1||body.rows.length>100) return json({error:"נדרשות 1 עד 100 רשומות לייבוא"},400);
 let rows;try{rows=latestRows(body.rows.map(validateRow))}catch(e){return json({error:e.message==="INVALID_DATE"?"נמצא תאריך לא תקין בקובץ":e.message==="MISSING_NAME"?"חסרים שם פרטי או שם משפחה באחת הרשומות":"מבנה הקובץ אינו תקין"},400)}
 const sid=await sessionIdFor(request),result={imported:0,skippedExisting:0,duplicatesDropped:body.rows.length-rows.length,invalidEmails:rows.filter(r=>!r.email).length,sourceRows:rows.length,failedSourceRow:null};
 const allow=[];
 for(const r of rows){
  if(r.email)allow.push(r);
  const anchor="ROW:"+r.sourceRow;
  const exists=await env.FAMILY_DB.prepare("SELECT mapping_id FROM source_mappings WHERE source_sheet=? AND source_anchor_key=? LIMIT 1").bind(SOURCE,anchor).first();
  if(exists){result.skippedExisting++;continue;}
  const familyId=crypto.randomUUID(),headId=crypto.randomUUID(),ops=[];
  ops.push({table:"families",action:"INSERT",payload:{family_id:familyId,family_name:r.lastName,match_status:"CONFIRMED",source_timestamp:r.sourceTimestamp,is_active:1}});
  ops.push(person(headId,familyId,"HEAD",r.firstName,r.lastName,"M",r.tribalStatus,r.nickname||null));
  if(r.birthDate)ops.push(birth(headId,familyId,r.birthDate));
  if(r.spouseName){const id=crypto.randomUUID();ops.push(person(id,familyId,"SPOUSE",r.spouseName,r.lastName,"F","NOT_APPLICABLE"));}
  r.children.forEach((c,i)=>{const id=crypto.randomUUID(),trib=c.gender==="M"?r.tribalStatus:(c.gender==="F"?"NOT_APPLICABLE":"UNKNOWN");ops.push(person(id,familyId,"CHILD",c.name,r.lastName,c.gender,trib,null,i+1));if(c.birthDate)ops.push(birth(id,familyId,c.birthDate));});
  for(const [role,name,date] of [["FATHER",r.fatherName,r.fatherDate],["MOTHER",r.motherName,r.motherDate]]){
   if(!name)continue;const parentId=crypto.randomUUID();
   ops.push({table:"deceased_parents",action:"INSERT",payload:{deceased_parent_id:parentId,family_id:familyId,parent_role:role,full_name:name,death_gregorian_date:date,date_origin:date?"FROM_GREGORIAN":"UNKNOWN",death_after_sunset:"UNKNOWN",date_status:"NEEDS_REVIEW"}});
   ops.push({table:"parent_child_links",action:"INSERT",payload:{link_id:crypto.randomUUID(),family_id:familyId,deceased_parent_id:parentId,person_id:headId,relation_type:"BIOLOGICAL",is_active:1}});
  }
  ops.push({table:"source_mappings",action:"INSERT",payload:{mapping_id:crypto.randomUUID(),source_sheet:SOURCE,source_anchor_key:anchor,entity_scope:"FAMILY",source_row_number:r.sourceRow,source_column_range:"A:AY",source_timestamp:r.sourceTimestamp,family_id:familyId,mapping_approval_status:"APPROVED",match_status:"CONFIRMED"}});
  if(r.email){ops.push({table:"user_permissions",action:"INSERT",payload:{permission_id:crypto.randomUUID(),family_id:familyId,person_id:headId,contact_email:r.email,google_account_email:r.email,approval_status:"APPROVED",can_manage_family:0,is_active:1}});}
  try{
   await writeFamilyBatch({db:env.FAMILY_DB,sessionId:sid,input:{batch_id:crypto.randomUUID(),idempotency_key:crypto.randomUUID(),source_sheet:SOURCE,change_source:"SHEETS_SYNC",operations:ops}});
   result.imported++;
  }catch(e){result.failedSourceRow=r.sourceRow;console.error("Initial family import stopped",e?.code||e?.message||"Unknown");return json({error:"הייבוא נעצר ברשומה "+r.sourceRow+". הרשומות הקודמות נשמרו; ניתן להפעיל שוב כדי לדלג עליהן.",...result},e?.status||503);}
 }
 for(const r of allow){
  await env.FAMILY_DB.prepare("INSERT INTO community_login_allowlist(email,source_sheet,source_row,imported_at,is_active) VALUES(?,?,?,?,1) ON CONFLICT(email) DO UPDATE SET source_sheet=excluded.source_sheet,source_row=excluded.source_row,imported_at=excluded.imported_at,is_active=1").bind(r.email,SOURCE,r.sourceRow,new Date().toISOString()).run();
 }
 if(result.imported>0){try{result.eventGeneration=await rebuildEventOccurrences(env.FAMILY_DB)}catch(e){console.error("Initial event generation after import failed",e?.message||"Unknown");result.eventGenerationError="הנתונים נשמרו, אך חישוב האירועים יידרש שוב מממשק הניהול."}}
 return json({ok:true,...result});
}
