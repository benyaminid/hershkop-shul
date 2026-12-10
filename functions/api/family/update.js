import{json,sameOrigin}from "../../_lib/admin-auth.js";
import{principal,emailFor,sessionIdFor}from "../../_family/google_auth.js";
import{hebrewNumeral,parseHebrewNumeral}from "../../_family/hebrew_date_text.js";\nimport{rebuildEventOccurrences}from "../../_family/event_generation.js";
const MONTHS=new Set(["NISSAN","IYYAR","SIVAN","TAMUZ","AV","ELUL","TISHREI","CHESHVAN","KISLEV","TEVET","SHEVAT","ADAR","ADAR_I","ADAR_II","AMBIGUOUS_ADAR"]);
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
const val=x=>x===null||x===undefined?"":String(x);
function validDate(s){if(!s)return true;if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+"T00:00:00.000Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s}
export async function onRequest(context){
 const {request,env}=context;
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(!sameOrigin(request))return json({error:"בקשה לא מורשית"},403);
 const actor=await principal(request,env);if(!actor)return json({error:"נדרשת התחברות"},401);
 if(!["FAMILY_USER","ADMIN"].includes(actor.type)||!actor.familyId)return json({error:"אין הרשאה"},403);
 let b;try{b=await request.json()}catch{return json({error:"נתונים לא תקינים"},400)}
 if(typeof b.personId!=="string"||!Number.isInteger(b.personVersion)||!b.birth||typeof b.birth!=="object")return json({error:"נתונים לא תקינים"},400);
 const first=String(b.firstName||"").trim(),last=String(b.lastName||"").trim(),nickname=String(b.nickname||"").trim();
 if(!first||!last||first.length>100||last.length>100||nickname.length>100)return json({error:"יש להזין שם פרטי ושם משפחה תקינים"},400);
 const birth=b.birth,greg=String(birth.gregorianDate||"").trim()||null,day=parseHebrewNumeral(birth.hebrewDay),month=String(birth.hebrewMonth||"").trim().toUpperCase()||null,year=birth.hebrewYear===""||birth.hebrewYear==null?null:(Number(birth.hebrewYear)>=5000?Number(birth.hebrewYear):5000+Number(parseHebrewNumeral(birth.hebrewYear))),sunset=["YES","NO","UNKNOWN"].includes(birth.afterSunset)?birth.afterSunset:"UNKNOWN";
 if(!validDate(greg)||(day!==null&&(!Number.isInteger(day)||day<1||day>30))||(year!==null&&(!Number.isInteger(year)||year<5000||year>6500))||(month!==null&&!MONTHS.has(month)))return json({error:"תאריך הלידה אינו תקין"},400);
 const explicit=day!==null&&month!==null,origin=greg?"FROM_GREGORIAN":explicit?"EXPLICIT_HEBREW":"UNKNOWN",complete=Boolean(greg||explicit),dateStatus=!complete?"PARTIAL":greg&&sunset==="UNKNOWN"?"NEEDS_REVIEW":"COMPLETE";
 const email=await emailFor(request,env),sessionId=await sessionIdFor(request),now=new Date().toISOString();
 try{
   const person=await env.FAMILY_DB.prepare("SELECT * FROM persons WHERE person_id=? AND family_id=? AND is_active=1").bind(b.personId,actor.familyId).first();
  if(!person)return json({error:"בן המשפחה לא נמצא"},404);
  if(Number(person.version)!==b.personVersion)return json({error:"המידע השתנה. רענן ונסה שוב."},409);
  const birthRow=await env.FAMILY_DB.prepare("SELECT * FROM person_birth_dates WHERE person_id=? AND family_id=?").bind(b.personId,actor.familyId).first();
  if(birthRow&&b.birthVersion!==Number(birthRow.version))return json({error:"תאריך הלידה השתנה. רענן ונסה שוב."},409);
  if(!birthRow&&b.birthVersion!==null)return json({error:"נתוני הלידה השתנו. רענן ונסה שוב."},409);
  const personFields={first_name:first,last_name:last,nickname:nickname||null},personChanges=Object.keys(personFields).filter(k=>val(person[k])!==val(personFields[k]));
  const birthFields={birth_gregorian_date:greg,birth_hebrew_day:null,birth_hebrew_day_text:day?hebrewNumeral(day):null,birth_hebrew_month:month,birth_hebrew_year:null,birth_hebrew_year_text:year?hebrewNumeral(year%1000):null,date_origin:origin,born_after_sunset:sunset,date_status:dateStatus};
  const birthChanges=birthRow?Object.keys(birthFields).filter(k=>val(birthRow[k])!==val(birthFields[k])):Object.keys(birthFields).filter(k=>birthFields[k]!==null&&birthFields[k]!=="UNKNOWN"&&birthFields[k]!=="PARTIAL");
  if(!personChanges.length&&!birthChanges.length)return json({ok:true,unchanged:true});
  const batchId=crypto.randomUUID(),idem=crypto.randomUUID(),hash=hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify({personId:b.personId,personFields,birthFields}))));
  const actorType=actor.type;
  const stmts=[env.FAMILY_DB.prepare("INSERT INTO batches(batch_id,idempotency_key,request_hash,source_sheet,change_source,actor_type,actor_user_id,actor_email,status,has_changes,created_at_utc) VALUES(?,?,?,?,?,?,?,?,?,?,?)").bind(batchId,idem,hash,"PERSONAL_AREA","PERSONAL_AREA",actorType,actor.userId,email,"PENDING",1,now)];
  const addAudit=(table,operation,field,oldValue,newValue)=>stmts.push(env.FAMILY_DB.prepare("INSERT INTO audit_log(audit_id,batch_id,operation_type,actor_type,actor_user_id,actor_email,change_source,table_name,record_id,family_id,person_id,deceased_parent_id,field_name,old_value,new_value,changed_at_utc) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(crypto.randomUUID(),batchId,operation,actorType,actor.userId,email,"PERSONAL_AREA",table,b.personId,actor.familyId,b.personId,null,field,oldValue===null?null:String(oldValue),newValue===null?null:String(newValue),now));
  if(personChanges.length){
   stmts.push(env.FAMILY_DB.prepare("INSERT INTO write_guards(guard_id,batch_id,session_id,family_id,table_name,record_id,operation,expected_version,created_at) VALUES(?,?,?,?,?,?,?,?,?)").bind(crypto.randomUUID(),batchId,sessionId,actor.familyId,"persons",b.personId,"UPDATE",b.personVersion,now));
   const sets=personChanges.map(k=>k+"=?").join(",");stmts.push(env.FAMILY_DB.prepare("UPDATE persons SET "+sets+",version=version+1,updated_at=? WHERE person_id=? AND family_id=? AND version=?").bind(...personChanges.map(k=>personFields[k]),now,b.personId,actor.familyId,b.personVersion));
   for(const k of personChanges)addAudit("persons","UPDATE",k,person[k],personFields[k]);
  }
  if(birthChanges.length){
   if(birthRow){
    stmts.push(env.FAMILY_DB.prepare("INSERT INTO write_guards(guard_id,batch_id,session_id,family_id,table_name,record_id,operation,expected_version,created_at) VALUES(?,?,?,?,?,?,?,?,?)").bind(crypto.randomUUID(),batchId,sessionId,actor.familyId,"person_birth_dates",b.personId,"UPDATE",Number(birthRow.version),now));
    const sets=birthChanges.map(k=>k+"=?").join(",");stmts.push(env.FAMILY_DB.prepare("UPDATE person_birth_dates SET "+sets+",version=version+1,updated_at=? WHERE person_id=? AND family_id=? AND version=?").bind(...birthChanges.map(k=>birthFields[k]),now,b.personId,actor.familyId,Number(birthRow.version)));
    for(const k of birthChanges)addAudit("person_birth_dates","UPDATE",k,birthRow[k],birthFields[k]);
   }else{
    stmts.push(env.FAMILY_DB.prepare("INSERT INTO write_guards(guard_id,batch_id,session_id,family_id,table_name,record_id,operation,expected_version,created_at) VALUES(?,?,?,?,?,?,?,?,?)").bind(crypto.randomUUID(),batchId,sessionId,actor.familyId,"person_birth_dates",b.personId,"INSERT",null,now));
    stmts.push(env.FAMILY_DB.prepare("INSERT INTO person_birth_dates(person_id,family_id,birth_gregorian_date,birth_hebrew_day,birth_hebrew_day_text,birth_hebrew_month,birth_hebrew_year,birth_hebrew_year_text,date_origin,born_after_sunset,date_status,version,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,1,?)").bind(b.personId,actor.familyId,greg,null,birthFields.birth_hebrew_day_text,month,null,birthFields.birth_hebrew_year_text,origin,sunset,dateStatus,now));
    for(const k of birthChanges)addAudit("person_birth_dates","INSERT",k,null,birthFields[k]);
   }
  }
  stmts.push(env.FAMILY_DB.prepare("DELETE FROM write_guards WHERE batch_id=?").bind(batchId));
  stmts.push(env.FAMILY_DB.prepare("UPDATE batches SET status='COMMITTED',completed_at_utc=? WHERE batch_id=?").bind(now,batchId));
  await env.FAMILY_DB.batch(stmts);
  context.waitUntil?.(rebuildEventOccurrences(env.FAMILY_DB).catch(e=>console.error("Background event refresh failed",e?.status||e?.message||"Unknown")));
  return json({ok:true,batchId,eventRefresh:"queued"});
 }catch(e){console.error("Family profile update failed",e?.message||"Unknown");return json({error:"לא ניתן לשמור את השינויים"},e?.message?.includes("AUTHORIZATION_REVOKED")?403:503)}
}