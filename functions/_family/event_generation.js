import{hebrewDateLabel}from "../_lib/hebrew-year.js";
import{parseHebrewNumeral,yearFromHebrewText}from "./hebrew_date_text.js";
import{fetchHebrewOccurrences}from "./hebcal_occurrences.js";
import{fetchChabadAdarYahrzeitOccurrences}from "./chabad_yahrzeit.js";
import{fetchCommunityBirthdayAdarOccurrences}from "./chabad_birthday.js";
const ADAR=new Set(["ADAR","ADAR_I","ADAR_II"]);
const MONTHS=new Set(["NISSAN","IYYAR","SIVAN","TAMUZ","AV","ELUL","TISHREI","CHESHVAN","KISLEV","TEVET","SHEVAT","ADAR","ADAR_I","ADAR_II","AMBIGUOUS_ADAR"]);
const nowHebrewYear=()=>Number(new Intl.DateTimeFormat("en-u-ca-hebrew",{year:"numeric",timeZone:"Asia/Jerusalem"}).format(new Date()));
const todayIsrael=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jerusalem",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const fullName=(a,b)=>[a,b].filter(Boolean).join(" ").trim();
const isAdarText=s=>/adar|אדר/i.test(String(s||""));
const hebrewYearFromText=s=>{const m=String(s||"").match(/\b(5\d{3})\b/);return m?Number(m[1]):null};
function gregorianBirthdayHebrewDate(event){
 const date=new Date(event.gregorianDate+"T12:00:00.000Z");
 if(!Number.isFinite(date.getTime()))throw new Error("Invalid Gregorian birthday date");
 if(event.afterSunset==="YES")date.setUTCDate(date.getUTCDate()+1);
 const parts=Object.fromEntries(new Intl.DateTimeFormat("en-u-ca-hebrew",{year:"numeric",month:"long",day:"numeric",timeZone:"Asia/Jerusalem"}).formatToParts(date).map(x=>[x.type,x.value]));
 const months={"Nisan":"NISSAN","Iyar":"IYYAR","Sivan":"SIVAN","Tamuz":"TAMUZ","Av":"AV","Elul":"ELUL","Tishri":"TISHREI","Heshvan":"CHESHVAN","Kislev":"KISLEV","Tevet":"TEVET","Shevat":"SHEVAT","Adar":"ADAR","Adar I":"ADAR_I","Adar II":"ADAR_II"};
 const hebrewYear=Number(parts.year),hebrewDay=Number(parts.day),hebrewMonth=months[parts.month];
 if(!Number.isInteger(hebrewYear)||!Number.isInteger(hebrewDay)||!hebrewMonth)throw new Error("Unable to resolve Hebrew birth date");
 return{hebrewYear,hebrewMonth,hebrewDay};
}
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function fetchWithRetry(url,options){
 let last;
 for(let attempt=0;attempt<3;attempt++){
  try{
   const response=await fetch(url,{...options,signal:AbortSignal.timeout(12000)});
   if(response.status!==429&&response.status<500)return response;
   last=new Error("Hebcal HTTP "+response.status);
  }catch(e){last=e}
  if(attempt<2)await sleep(350*(attempt+1));
 }
 throw last||new Error("Hebcal request failed");
}
function reviewFor(event,reason,generatedAt,sourceDate=null){
 return{review_id:crypto.randomUUID(),event_key:event.eventId,family_id:event.familyId,family_name:event.familyName,event_type:event.type,subject_role:event.subjectRole,subject_name:event.subjectName,source_date:sourceDate,reason,generated_at:generatedAt};
}
function occurrenceRow(event,occurrence,generatedAt,{age=null,forceReview=null}={}){
 const hebrewDate=occurrence.hebrewDate||null;
 const needsAge=event.type==="BIRTHDAY"&&event.subjectRole==="CHILD"&&event.subjectGender==="M";
 const review=forceReview||(needsAge&&(!Number.isInteger(age)||age<0||age>150)?(Number.isInteger(age)&&age>150?"AGE_OUT_OF_RANGE":"AGE_UNAVAILABLE"):null);
 const safeAge=Number.isInteger(age)&&age>=0&&age<=150?age:null;
 return{
  occurrence_id:crypto.randomUUID(),event_key:event.eventId,family_id:event.familyId,family_name:event.familyName,
  event_type:event.type,event_date:occurrence.occurrenceDate,hebrew_date:hebrewDate,
  subject_role:event.subjectRole,subject_person_id:event.subjectPersonId,subject_name:event.subjectName,
  subject_gender:event.subjectGender,subject_age:safeAge,subject_tribal_status:event.subjectTribalStatus||"UNKNOWN",
  head_person_id:event.head.personId,head_name:event.head.personName,head_tribal_status:event.head.tribalStatus||"UNKNOWN",
  calculation_status:review?"NEEDS_REVIEW":"READY",review_reason:review,generated_at:generatedAt
 };
}
function sourceDateLabel(event){
 if(event.dateOrigin==="FROM_GREGORIAN")return event.gregorianDate||null;
 if(event.hebrewDay&&event.hebrewMonth)return[event.hebrewDay,event.hebrewMonth,event.hebrewYear||""].filter(Boolean).join(" ");
 return null;
}
function baseEvent(row,type,role,subjectId,subjectName,subjectGender,tribalStatus,date){
 return{eventId:type+":"+subjectId,familyId:row.family_id,familyName:row.family_name,type,subjectRole:role,subjectPersonId:type==="YAHRZEIT"?null:subjectId,subjectName,subjectGender,subjectTribalStatus:tribalStatus||"UNKNOWN",head:{personId:row.head_person_id,personName:fullName(row.head_first_name,row.head_last_name),tribalStatus:row.head_tribal_status||"UNKNOWN"},dateOrigin:date.date_origin,dateStatus:date.date_status,gregorianDate:type==="BIRTHDAY"?date.birth_gregorian_date:date.death_gregorian_date,afterSunset:type==="BIRTHDAY"?date.born_after_sunset:date.death_after_sunset,hebrewDay:type==="BIRTHDAY"?date.birth_hebrew_day:date.death_hebrew_day,hebrewMonth:type==="BIRTHDAY"?date.birth_hebrew_month:date.death_hebrew_month,hebrewYear:type==="BIRTHDAY"?date.birth_hebrew_year:date.death_hebrew_year};
}
async function writeStage(db,generationId,occurrences,reviews,generatedAt){
 const occurrenceSql=`INSERT INTO event_occurrences_stage(generation_id,occurrence_id,event_key,family_id,family_name,event_type,event_date,hebrew_date,subject_role,subject_person_id,subject_name,subject_gender,subject_age,subject_tribal_status,head_person_id,head_name,head_tribal_status,calculation_status,review_reason,generated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`;
 const reviewSql=`INSERT INTO event_calculation_reviews_stage(generation_id,review_id,event_key,family_id,family_name,event_type,subject_role,subject_name,source_date,reason,generated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)`;
 for(let i=0;i<occurrences.length;i+=40){
  const statements=occurrences.slice(i,i+40).map(x=>db.prepare(occurrenceSql).bind(generationId,x.occurrence_id,x.event_key,x.family_id,x.family_name,x.event_type,x.event_date,x.hebrew_date,x.subject_role,x.subject_person_id,x.subject_name,x.subject_gender,x.subject_age,x.subject_tribal_status,x.head_person_id,x.head_name,x.head_tribal_status,x.calculation_status,x.review_reason,x.generated_at));
  if(statements.length)await db.batch(statements);
 }
 for(let i=0;i<reviews.length;i+=40){
  const statements=reviews.slice(i,i+40).map(x=>db.prepare(reviewSql).bind(generationId,x.review_id,x.event_key,x.family_id,x.family_name,x.event_type,x.subject_role,x.subject_name,x.source_date,x.reason,x.generated_at));
  if(statements.length)await db.batch(statements);
 }
}
export async function rebuildEventOccurrences(db,{fetchImpl=fetch}={}){
 if(!db?.prepare||!db?.batch)throw new Error("D1_UNAVAILABLE");
 const generatedAt=new Date().toISOString(),generationId=crypto.randomUUID(),today=todayIsrael(),currentYear=nowHebrewYear(),targetYears=[currentYear,currentYear+1];
 await db.prepare("UPDATE event_generation_runs SET status='FAILED',completed_at=?,error_code='STALE_RUN' WHERE status='RUNNING' AND julianday(started_at) < julianday('now','-15 minutes')").bind(generatedAt).run();
 const started=await db.prepare("INSERT INTO event_generation_runs(generation_id,started_at,status) SELECT ?,?,'RUNNING' WHERE NOT EXISTS(SELECT 1 FROM event_generation_runs WHERE status='RUNNING')").bind(generationId,generatedAt).run();
 if(!Number(started?.meta?.changes||0))return{generationId:null,skipped:true,reason:"ALREADY_RUNNING",generatedAt};
 const occurrences=[],reviews=[],eventMap=new Map(),standard=[],adarBirthdays=[],gregorianAdarBirthdays=[],adarYahrzeits=[];
 try{
  const familyCount=await db.prepare("SELECT COUNT(*) AS n FROM families WHERE is_active=1 AND match_status='CONFIRMED'").first();
  if(!Number(familyCount?.n))throw new Error("NO_CONFIRMED_FAMILIES");
  const people=await db.prepare(`SELECT p.person_id,p.family_id,p.role,p.child_index,p.first_name,p.last_name,p.gender,CASE WHEN p.role='CHILD' AND p.gender='M' THEN h.tribal_status ELSE p.tribal_status END AS tribal_status,p.is_active,
 b.birth_gregorian_date,b.birth_hebrew_day_text,b.birth_hebrew_year_text,b.birth_hebrew_day,b.birth_hebrew_month,b.birth_hebrew_year,b.date_origin,b.born_after_sunset,b.date_status,
 f.family_name,h.person_id AS head_person_id,h.first_name AS head_first_name,h.last_name AS head_last_name,h.tribal_status AS head_tribal_status
 FROM persons p JOIN families f ON f.family_id=p.family_id
 JOIN persons h ON h.family_id=f.family_id AND h.role='HEAD' AND h.is_active=1
 LEFT JOIN person_birth_dates b ON b.person_id=p.person_id AND b.family_id=p.family_id
 WHERE p.is_active=1 AND f.is_active=1 AND f.match_status='CONFIRMED'
 ORDER BY f.family_name,p.role,p.child_index`).all();
  const addReview=(event,reason,sourceDate)=>reviews.push(reviewFor(event,reason,generatedAt,sourceDate));
  const headless=await db.prepare(`SELECT f.family_id,f.family_name FROM families f WHERE f.is_active=1 AND f.match_status='CONFIRMED' AND NOT EXISTS(SELECT 1 FROM persons h WHERE h.family_id=f.family_id AND h.role='HEAD' AND h.is_active=1)`).all();
  for(const f of headless.results||[])addReview({eventId:"FAMILY_HEAD:"+f.family_id,familyId:f.family_id,familyName:f.family_name,type:"BIRTHDAY",subjectRole:"HEAD",subjectName:f.family_name},"ACTIVE_HEAD_MISSING",null);
  for(const row of people.results||[]){
   const event=baseEvent(row,"BIRTHDAY",row.role,row.person_id,fullName(row.first_name,row.last_name),row.gender,row.tribal_status,{
    date_origin:row.date_origin,date_status:row.date_status,birth_gregorian_date:row.birth_gregorian_date,born_after_sunset:row.born_after_sunset,birth_hebrew_day:parseHebrewNumeral(row.birth_hebrew_day_text)||Number(row.birth_hebrew_day),birth_hebrew_month:row.birth_hebrew_month,birth_hebrew_year:yearFromHebrewText(row.birth_hebrew_year_text)||Number(row.birth_hebrew_year)
   });
   eventMap.set(event.eventId,event);
   if(event.dateOrigin==="FROM_GREGORIAN"&&event.afterSunset==="UNKNOWN"){addReview(event,"SUNSET_STATUS_UNKNOWN",sourceDateLabel(event));continue}
   if(!row.date_status||row.date_status!=="COMPLETE"){addReview(event,"BIRTH_DATE_INCOMPLETE",sourceDateLabel(event));continue}
   if(event.dateOrigin==="EXPLICIT_HEBREW"&&(!Number.isInteger(event.hebrewYear)||!Number.isInteger(event.hebrewDay)||!MONTHS.has(event.hebrewMonth))){addReview(event,"HEBREW_BIRTH_DATE_INCOMPLETE",sourceDateLabel(event));continue}
   if(event.dateOrigin==="EXPLICIT_HEBREW"&&event.hebrewMonth==="AMBIGUOUS_ADAR"){addReview(event,"AMBIGUOUS_ADAR",sourceDateLabel(event));continue}
   if(event.dateOrigin==="EXPLICIT_HEBREW"&&ADAR.has(event.hebrewMonth)){adarBirthdays.push(event);continue}
   if(event.dateOrigin==="FROM_GREGORIAN"&&event.afterSunset==="UNKNOWN"){addReview(event,"SUNSET_STATUS_UNKNOWN",sourceDateLabel(event));continue}
   if(event.dateOrigin==="FROM_GREGORIAN"){
    try{const birth=gregorianBirthdayHebrewDate(event);if(ADAR.has(birth.hebrewMonth)){event.hebrewYear=birth.hebrewYear;event.hebrewMonth=birth.hebrewMonth;event.hebrewDay=birth.hebrewDay;gregorianAdarBirthdays.push(event);continue}}catch(error){addReview(event,"GREGORIAN_BIRTH_HEBREW_DATE_CONVERSION_FAILED",sourceDateLabel(event));continue}
   }
   if(!["FROM_GREGORIAN","EXPLICIT_HEBREW"].includes(event.dateOrigin)){addReview(event,"BIRTH_DATE_ORIGIN_UNKNOWN",sourceDateLabel(event));continue}
   standard.push({...event,type:"BIRTHDAY",dateStatus:"COMPLETE"});
  }
  const deceased=await db.prepare(`SELECT DISTINCT d.deceased_parent_id,d.family_id,d.parent_role,d.full_name,d.death_gregorian_date,d.death_hebrew_day_text,d.death_hebrew_year_text,d.death_hebrew_day,d.death_hebrew_month,d.death_hebrew_year,d.date_origin,d.death_after_sunset,d.date_status,
 f.family_name,h.person_id AS head_person_id,h.first_name AS head_first_name,h.last_name AS head_last_name,h.tribal_status AS head_tribal_status
 FROM deceased_parents d JOIN families f ON f.family_id=d.family_id
 JOIN persons h ON h.family_id=f.family_id AND h.role='HEAD' AND h.is_active=1
 JOIN parent_child_links l ON l.family_id=d.family_id AND l.deceased_parent_id=d.deceased_parent_id AND l.is_active=1 AND l.relation_type='BIOLOGICAL'
 JOIN persons linked ON linked.family_id=d.family_id AND linked.person_id=l.person_id AND linked.is_active=1
 WHERE f.is_active=1 AND f.match_status='CONFIRMED'`).all();
  for(const row of deceased.results||[]){
   const event=baseEvent(row,"YAHRZEIT","DECEASED_PARENT",row.deceased_parent_id,row.full_name,null,"UNKNOWN",{
    date_origin:row.date_origin,date_status:row.date_status,death_gregorian_date:row.death_gregorian_date,death_after_sunset:row.death_after_sunset,death_hebrew_day:parseHebrewNumeral(row.death_hebrew_day_text)||Number(row.death_hebrew_day),death_hebrew_month:row.death_hebrew_month,death_hebrew_year:yearFromHebrewText(row.death_hebrew_year_text)||Number(row.death_hebrew_year)
   });
   eventMap.set(event.eventId,event);
   if(event.dateOrigin==="FROM_GREGORIAN"&&event.afterSunset==="UNKNOWN"){addReview(event,"SUNSET_STATUS_UNKNOWN",sourceDateLabel(event));continue}
   if(row.date_status!=="COMPLETE"){addReview(event,"YAHRZEIT_DATE_INCOMPLETE",sourceDateLabel(event));continue}
   if(event.dateOrigin==="EXPLICIT_HEBREW"&&(!Number.isInteger(event.hebrewYear)||!Number.isInteger(event.hebrewDay)||!MONTHS.has(event.hebrewMonth))){addReview(event,"HEBREW_YAHRZEIT_DATE_INCOMPLETE",sourceDateLabel(event));continue}
   if(event.dateOrigin==="EXPLICIT_HEBREW"&&event.hebrewMonth==="AMBIGUOUS_ADAR"){addReview(event,"AMBIGUOUS_ADAR",sourceDateLabel(event));continue}
   if(event.dateOrigin==="EXPLICIT_HEBREW"&&ADAR.has(event.hebrewMonth)){adarYahrzeits.push(event);continue}
   if(event.dateOrigin==="FROM_GREGORIAN"&&event.afterSunset==="UNKNOWN"){addReview(event,"SUNSET_STATUS_UNKNOWN",sourceDateLabel(event));continue}
   if(!["FROM_GREGORIAN","EXPLICIT_HEBREW"].includes(event.dateOrigin)){addReview(event,"YAHRZEIT_DATE_ORIGIN_UNKNOWN",sourceDateLabel(event));continue}
   standard.push(event);
  }
  const standardInput=standard.map(e=>({eventId:e.eventId,type:e.type,dateOrigin:e.dateOrigin,dateStatus:e.dateStatus,gregorianDate:e.gregorianDate,afterSunset:e.afterSunset,hebrewDay:e.hebrewDay,hebrewMonth:e.hebrewMonth,hebrewYear:e.hebrewYear}));
  if(standardInput.length){
   const result=await fetchHebrewOccurrences(standardInput,{years:5,fetchImpl});
   const reviewedEventIds=new Set(result.review.map(r=>r.eventId)),futureEventIds=new Set();
   for(const r of result.review){const e=eventMap.get(r.eventId);if(e)addReview(e,r.reason,sourceDateLabel(e))}
   for(const occ of result.occurrences){
    const e=eventMap.get(occ.eventId);if(!e)continue;
    if(occ.occurrenceDate<today)continue;
    futureEventIds.add(e.eventId);
    const targetYear=hebrewYearFromText(occ.hebrewDate),age=Number.isInteger(occ.anniversary)?occ.anniversary:(Number.isInteger(targetYear)&&Number.isInteger(e.hebrewYear)?targetYear-e.hebrewYear:null);
    occurrences.push(occurrenceRow(e,{occurrenceDate:occ.occurrenceDate,hebrewDate:occ.hebrewDate},generatedAt,{age}));
   }
   for(const e of standard)if(!futureEventIds.has(e.eventId)&&!reviewedEventIds.has(e.eventId))addReview(e,"NO_FUTURE_OCCURRENCE_RETURNED",sourceDateLabel(e));
  }
  if(gregorianAdarBirthdays.length){
   for(const e of gregorianAdarBirthdays){
    try{
     const birth={hebrewYear:e.hebrewYear,hebrewMonth:e.hebrewMonth,hebrewDay:e.hebrewDay},years=targetYears.filter(y=>y>birth.hebrewYear);
     if(!years.length){addReview(e,"BIRTH_HEBREW_YEAR_OUT_OF_RANGE",sourceDateLabel(e));continue}
     const result=await fetchCommunityBirthdayAdarOccurrences([{eventId:e.eventId,type:"BIRTHDAY",...birth}],{targetYears:years,fetchImpl});
     for(const occ of result)if(occ.occurrenceDate>=today)occurrences.push(occurrenceRow(e,occ,generatedAt,{age:occ.age}));
    }catch(error){addReview(e,"GREGORIAN_ADAR_BIRTHDAY_CONVERSION_FAILED",sourceDateLabel(e))}
   }
  }
  if(adarBirthdays.length){
   for(const e of adarBirthdays){
    const years=targetYears.filter(y=>y>e.hebrewYear);
    if(!years.length){addReview(e,"BIRTH_HEBREW_YEAR_OUT_OF_RANGE",sourceDateLabel(e));continue}
    const result=await fetchCommunityBirthdayAdarOccurrences([{eventId:e.eventId,type:"BIRTHDAY",hebrewYear:e.hebrewYear,hebrewMonth:e.hebrewMonth,hebrewDay:e.hebrewDay}],{targetYears:years,fetchImpl});
    for(const occ of result)if(occ.occurrenceDate>=today)occurrences.push(occurrenceRow(e,occ,generatedAt,{age:occ.age}));
   }
  }
  if(adarYahrzeits.length){
   const custom=[];
   for(const e of adarYahrzeits){const years=targetYears.filter(y=>y>e.hebrewYear);if(!years.length){addReview(e,"DEATH_HEBREW_YEAR_OUT_OF_RANGE",sourceDateLabel(e));continue}custom.push(e)}
   for(const e of custom){
    const result=await fetchChabadAdarYahrzeitOccurrences([{eventId:e.eventId,type:"YAHRZEIT",hebrewYear:e.hebrewYear,hebrewMonth:e.hebrewMonth,hebrewDay:e.hebrewDay}],{targetYears:targetYears.filter(y=>y>e.hebrewYear),fetchImpl});
    for(const occ of result)if(occ.occurrenceDate>=today)occurrences.push(occurrenceRow(e,occ,generatedAt));
   }
  }
  const missingLinks=await db.prepare(`SELECT d.deceased_parent_id,d.family_id,d.parent_role,d.full_name,d.death_gregorian_date,d.death_hebrew_day_text,d.death_hebrew_year_text,d.death_hebrew_day,d.death_hebrew_month,d.death_hebrew_year,d.date_origin,d.death_after_sunset,d.date_status,f.family_name,h.person_id AS head_person_id,h.first_name AS head_first_name,h.last_name AS head_last_name,h.tribal_status AS head_tribal_status
 FROM deceased_parents d JOIN families f ON f.family_id=d.family_id
 JOIN persons h ON h.family_id=f.family_id AND h.role='HEAD' AND h.is_active=1
 LEFT JOIN parent_child_links l ON l.family_id=d.family_id AND l.deceased_parent_id=d.deceased_parent_id AND l.is_active=1 AND l.relation_type='BIOLOGICAL'
 WHERE f.is_active=1 AND f.match_status='CONFIRMED' AND l.link_id IS NULL`).all();
  for(const row of missingLinks.results||[]){const e=baseEvent(row,"YAHRZEIT","DECEASED_PARENT",row.deceased_parent_id,row.full_name,null,"UNKNOWN",{date_origin:row.date_origin,date_status:row.date_status,death_gregorian_date:row.death_gregorian_date,death_after_sunset:row.death_after_sunset,death_hebrew_day:parseHebrewNumeral(row.death_hebrew_day_text)||Number(row.death_hebrew_day),death_hebrew_month:row.death_hebrew_month,death_hebrew_year:yearFromHebrewText(row.death_hebrew_year_text)||Number(row.death_hebrew_year)});addReview(e,"BIOLOGICAL_LINK_NOT_CONFIRMED",sourceDateLabel(e))}
  for(const occurrence of occurrences)occurrence.hebrewDate=hebrewDateLabel(occurrence.hebrewDate);
  await writeStage(db,generationId,occurrences,reviews,generatedAt);
  await db.batch([
   db.prepare("DELETE FROM event_occurrences"),
   db.prepare("INSERT INTO event_occurrences(occurrence_id,event_key,family_id,family_name,event_type,event_date,hebrew_date,subject_role,subject_person_id,subject_name,subject_gender,subject_age,subject_tribal_status,head_person_id,head_name,head_tribal_status,calculation_status,review_reason,generated_at) SELECT occurrence_id,event_key,family_id,family_name,event_type,event_date,hebrew_date,subject_role,subject_person_id,subject_name,subject_gender,subject_age,subject_tribal_status,head_person_id,head_name,head_tribal_status,calculation_status,review_reason,generated_at FROM event_occurrences_stage WHERE generation_id=?").bind(generationId),
   db.prepare("DELETE FROM event_calculation_reviews"),
   db.prepare("INSERT INTO event_calculation_reviews(review_id,event_key,family_id,family_name,event_type,subject_role,subject_name,source_date,reason,generated_at) SELECT review_id,event_key,family_id,family_name,event_type,subject_role,subject_name,source_date,reason,generated_at FROM event_calculation_reviews_stage WHERE generation_id=?").bind(generationId),
   db.prepare("DELETE FROM event_occurrences_stage WHERE generation_id=?").bind(generationId),
   db.prepare("DELETE FROM event_calculation_reviews_stage WHERE generation_id=?").bind(generationId),
   db.prepare("UPDATE event_generation_runs SET status='COMPLETED',completed_at=?,occurrence_count=?,review_count=? WHERE generation_id=?").bind(new Date().toISOString(),occurrences.length,reviews.length,generationId)
  ]);
  return{generationId,occurrenceCount:occurrences.length,reviewCount:reviews.length,generatedAt};
 }catch(error){
  try{await db.prepare("UPDATE event_generation_runs SET status='FAILED',completed_at=?,error_code=? WHERE generation_id=?").bind(new Date().toISOString(),String(error?.status||error?.message||"GENERATION_FAILED").slice(0,100),generationId).run()}catch{}
  try{await db.prepare("DELETE FROM event_occurrences_stage WHERE generation_id=?").bind(generationId).run();await db.prepare("DELETE FROM event_calculation_reviews_stage WHERE generation_id=?").bind(generationId).run()}catch{}
  throw error;
 }
}
