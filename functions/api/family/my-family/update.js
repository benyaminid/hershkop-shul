import{hebrewNumeral,parseHebrewNumeral}from "../../../_family/hebrew_date_text.js";
import{json,sameOrigin}from "../../../_lib/admin-auth.js";
import{principal,sessionIdFor,emailFor}from "../../../_family/google_auth.js";
import{writeFamilyBatch}from "../../../_family/d1_writer.js";
import{rebuildEventOccurrences}from "../../../_family/event_generation.js";
const MONTHS=new Set(["NISSAN","IYYAR","SIVAN","TAMUZ","AV","ELUL","TISHREI","CHESHVAN","KISLEV","TEVET","SHEVAT","ADAR","ADAR_I","ADAR_II","AMBIGUOUS_ADAR"]);
const SUNSET=new Set(["YES","NO","UNKNOWN"]);
const validDate=s=>!s||(/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+"T00:00:00Z"))&&new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s);
function dates(x,birth){
 const greg=String(x.gregorianDate||"").trim()||null,day=parseHebrewNumeral(x.hebrewDay),month=String(x.hebrewMonth||"").trim().toUpperCase()||null,year=x.hebrewYear===""||x.hebrewYear==null?null:(Number(x.hebrewYear)>=5000?Number(x.hebrewYear):5000+Number(parseHebrewNumeral(x.hebrewYear))),sunset=birth?(x.afterSunset==="YES"?"YES":"NO"):(SUNSET.has(x.afterSunset)?x.afterSunset:"UNKNOWN");
 if(!validDate(greg)||(day!==null&&(!Number.isInteger(day)||day<1||day>30))||(year!==null&&(!Number.isInteger(year)||year<5000||year>6500))||(month!==null&&!MONTHS.has(month)))throw Object.assign(new Error("תאריך אינו תקין"),{status:400});
 const explicit=day!==null&&month!==null,origin=greg?"FROM_GREGORIAN":explicit?"EXPLICIT_HEBREW":"UNKNOWN",complete=Boolean(greg||explicit),status=!complete?"PARTIAL":greg&&sunset==="UNKNOWN"?"NEEDS_REVIEW":"COMPLETE";
 return birth?{birth_gregorian_date:greg,birth_hebrew_day:null,birth_hebrew_month:month,birth_hebrew_year:null,birth_hebrew_day_text:day?hebrewNumeral(day):null,birth_hebrew_year_text:year?hebrewNumeral(year%1000):null,date_origin:origin,born_after_sunset:sunset,date_status:status}:{death_gregorian_date:greg,death_hebrew_day:null,death_hebrew_month:month,death_hebrew_year:null,death_hebrew_day_text:day?hebrewNumeral(day):null,death_hebrew_year_text:year?hebrewNumeral(year%1000):null,date_origin:origin,death_after_sunset:sunset,date_status:status};
}
export async function onRequest(context){
 const {request,env}=context;
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(!sameOrigin(request))return json({error:"בקשה לא מורשית"},403);
 const actor=await principal(request,env);if(!actor)return json({error:"נדרשת התחברות"},401);
 if(!["FAMILY_USER","ADMIN"].includes(actor.type)||!actor.familyId)return json({error:"אין הרשאה"},403);
 let b;try{b=await request.json()}catch{return json({error:"נתונים לא תקינים"},400)}
 try{
  const family=await env.FAMILY_DB.prepare("SELECT family_id FROM families WHERE family_id=? AND is_active=1 AND match_status='CONFIRMED'").bind(actor.familyId).first();
  if(!family)return json({error:"המשפחה אינה מאושרת"},403);
  const ops=[];
  const people=Array.isArray(b.people)?b.people:[],deceased=Array.isArray(b.deceasedParents)?b.deceasedParents:[],links=Array.isArray(b.links)?b.links:[];
  if(people.length>20||deceased.length>20||links.length>50)return json({error:"חריגה ממספר הרשומות המותר"},400);
  for(const x of people){
   if(!x||typeof x.id!=="string")return json({error:"נתוני בן משפחה לא תקינים"},400);if(x.publishBirthday!==undefined&&typeof x.publishBirthday!=="boolean")return json({error:"העדפת שיתוף יום ההולדת אינה תקינה"},400);
   const isNew=x.isNew===true;let childIndex=null,old=null;
   if(isNew){
    if(x.personVersion!==0)return json({error:"נתוני בן משפחה חדש לא תקינים"},400);
    if(x.role==="SPOUSE"){
     const actorEmail=await emailFor(request,env);
     const head=await env.FAMILY_DB.prepare("SELECT p.person_id FROM persons p JOIN user_permissions u ON u.person_id=p.person_id AND u.family_id=p.family_id WHERE p.family_id=? AND p.role='HEAD' AND lower(u.google_account_email)=lower(?) AND u.approval_status='APPROVED' AND u.is_active=1 AND p.is_active=1 LIMIT 1").bind(actor.familyId,actorEmail||"").first();
     if(actor.type!=="ADMIN"&&!head)return json({error:"רק ראש בית האב יכול להוסיף בת זוג"},403);
     const spouse=await env.FAMILY_DB.prepare("SELECT person_id FROM persons WHERE family_id=? AND role='SPOUSE' AND is_active=1 LIMIT 1").bind(actor.familyId).first();
     if(spouse)return json({error:"כבר קיימת בת זוג במשפחה"},409);
    }else{
     const c=await env.FAMILY_DB.prepare("SELECT COUNT(*) AS n,COALESCE(MAX(child_index),0) AS m FROM persons WHERE family_id=? AND role='CHILD' AND is_active=1").bind(actor.familyId).first();
     if(Number(c?.n||0)>=9)return json({error:"ניתן להוסיף עד 9 ילדים למשפחה"},400);
     childIndex=Number(c?.m||0)+1;
    }
   }
   else{if(!Number.isInteger(x.personVersion))return json({error:"נתוני בן משפחה לא תקינים"},400);old=await env.FAMILY_DB.prepare("SELECT version FROM persons WHERE person_id=? AND family_id=? AND is_active=1").bind(x.id,actor.familyId).first();if(!old)return json({error:"בן המשפחה לא נמצא"},404);if(Number(old.version)!==x.personVersion)return json({error:"פרטי בן המשפחה השתנו. רענן ונסה שוב."},409)}
   const first=String(x.firstName||"").trim(),last=String(x.lastName||"").trim(),nickname=String(x.nickname||"").trim(),rawPhone=x.phoneNumber===undefined?undefined:String(x.phoneNumber||"").trim();
   const phoneDigits=(rawPhone?.match(/\d/g)||[]).length;
   if(rawPhone!==undefined&&(rawPhone.length>30||!/^[+0-9().\s-]*$/.test(rawPhone)||(rawPhone.length>0&&(phoneDigits<7||phoneDigits>15))))return json({error:"מספר הטלפון אינו תקין"},400);
   const phoneNumber=rawPhone===undefined?undefined:(rawPhone||null),gender=["M","F","UNKNOWN"].includes(x.gender)?x.gender:"UNKNOWN";
   if(!first||!last||first.length>100||last.length>100||nickname.length>100)return json({error:"יש להזין שם פרטי ושם משפחה תקינים"},400);
   const personRole=x.role==="SPOUSE"?"SPOUSE":x.role==="HEAD"?"HEAD":"CHILD";
   const storedTribalStatus=personRole==="HEAD"?(["COHEN","LEVI","ISRAEL","UNKNOWN"].includes(x.tribalStatus)?x.tribalStatus:"UNKNOWN"):personRole==="SPOUSE"?"NOT_APPLICABLE":gender==="F"?"NOT_APPLICABLE":"UNKNOWN";
   if(isNew)ops.push({table:"persons",action:"INSERT",payload:{person_id:x.id,family_id:actor.familyId,role:personRole,child_index:childIndex,first_name:first,last_name:last,nickname:nickname||null,gender:personRole==="SPOUSE"?"F":gender,tribal_status:storedTribalStatus,publish_birthday:x.publishBirthday===true?1:0,phone_number:phoneNumber??null}});
   else ops.push({table:"persons",action:"UPDATE",payload:{person_id:x.id,family_id:actor.familyId,expected_version:x.personVersion,first_name:first,last_name:last,nickname:nickname||null,gender,tribal_status:storedTribalStatus,...(typeof x.publishBirthday==="boolean"?{publish_birthday:x.publishBirthday?1:0}:{}),...(phoneNumber!==undefined?{phone_number:phoneNumber}:{})}});
   const bd=dates(x.birth||{},true),oldBirth=isNew?null:await env.FAMILY_DB.prepare("SELECT version FROM person_birth_dates WHERE person_id=? AND family_id=?").bind(x.id,actor.familyId).first();
   if(oldBirth){if(x.birthVersion!==Number(oldBirth.version))return json({error:"תאריך הלידה השתנה. רענן ונסה שוב."},409);ops.push({table:"person_birth_dates",action:"UPDATE",payload:{person_id:x.id,family_id:actor.familyId,expected_version:Number(oldBirth.version),...bd}})}
   else{if(!isNew&&x.birthVersion!==null&&x.birthVersion!==undefined)return json({error:"נתוני הלידה השתנו. רענן ונסה שוב."},409);ops.push({table:"person_birth_dates",action:"INSERT",payload:{person_id:x.id,family_id:actor.familyId,...bd}})}
  }
  for(const x of deceased){
   if(!x||typeof x.id!=="string"||!["FATHER","MOTHER"].includes(x.role))return json({error:"נתוני אזכרה לא תקינים"},400);
   const fullName=String(x.fullName||"").trim();if(!fullName||fullName.length>160)return json({error:"יש להזין שם מלא לנפטר"},400);
   const dd=dates(x,false),old=await env.FAMILY_DB.prepare("SELECT version FROM deceased_parents WHERE deceased_parent_id=? AND family_id=?").bind(x.id,actor.familyId).first();
   if(x.isNew===true){if(old)return json({error:"רשומת אזכרה קיימת"},409);ops.push({table:"deceased_parents",action:"INSERT",payload:{deceased_parent_id:x.id,family_id:actor.familyId,parent_role:x.role,full_name:fullName,...dd}})}
   else{if(!old)return json({error:"רשומת האזכרה לא נמצאה"},404);if(Number(old.version)!==x.version)return json({error:"פרטי האזכרה השתנו. רענן ונסה שוב."},409);ops.push({table:"deceased_parents",action:"UPDATE",payload:{deceased_parent_id:x.id,family_id:actor.familyId,expected_version:x.version,full_name:fullName,...dd}})}
  }
  for(const x of links){
   if(!x||typeof x.id!=="string"||typeof x.deceasedParentId!=="string"||typeof x.personId!=="string"||!["BIOLOGICAL","GUARDIANSHIP","OTHER"].includes(x.relationType))return json({error:"קשר משפחתי לא תקין"},400);
   if(!deceased.some(d=>d.id===x.deceasedParentId)&&!await env.FAMILY_DB.prepare("SELECT deceased_parent_id FROM deceased_parents WHERE deceased_parent_id=? AND family_id=?").bind(x.deceasedParentId,actor.familyId).first())return json({error:"הנפטר אינו שייך למשפחה"},403);
   if(!await env.FAMILY_DB.prepare("SELECT person_id FROM persons WHERE person_id=? AND family_id=? AND is_active=1").bind(x.personId,actor.familyId).first())return json({error:"בן המשפחה אינו שייך למשפחה"},403);
   const active=x.active===false?0:1,old=await env.FAMILY_DB.prepare("SELECT version FROM parent_child_links WHERE link_id=? AND family_id=?").bind(x.id,actor.familyId).first();
   if(x.isNew===true){if(old)return json({error:"הקשר כבר קיים"},409);if(active)ops.push({table:"parent_child_links",action:"INSERT",payload:{link_id:x.id,family_id:actor.familyId,deceased_parent_id:x.deceasedParentId,person_id:x.personId,relation_type:x.relationType,is_active:1}})}
   else{if(!old)return json({error:"הקשר המשפחתי לא נמצא"},404);if(Number(old.version)!==x.version)return json({error:"הקשר המשפחתי השתנה. רענן ונסה שוב."},409);ops.push({table:"parent_child_links",action:"UPDATE",payload:{link_id:x.id,family_id:actor.familyId,expected_version:x.version,relation_type:x.relationType,is_active:active}})}
  }
  if(!ops.length)return json({ok:true,unchanged:true});
  const result=await writeFamilyBatch({db:env.FAMILY_DB,sessionId:await sessionIdFor(request),input:{batch_id:crypto.randomUUID(),idempotency_key:crypto.randomUUID(),source_sheet:"PERSONAL_AREA",change_source:"PERSONAL_AREA",operations:ops}});
  context.waitUntil?.(rebuildEventOccurrences(env.FAMILY_DB).catch(e=>console.error("Background family event refresh failed",e?.status||e?.message||"Unknown")));
  return json({ok:true,batchId:result.batch_id,changedFields:result.changed_fields});
 }catch(e){console.error("Family self-service update failed",e?.code||e?.message||"Unknown");return json({error:e?.message==="תאריך אינו תקין"?e.message:"לא ניתן לשמור את פרטי המשפחה"},e?.status||503)}
}