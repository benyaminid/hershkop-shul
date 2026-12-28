import { hebrewYearLabel } from "../_lib/hebrew-year.js";
const HEBREW_VALUES={א:1,ב:2,ג:3,ד:4,ה:5,ו:6,ז:7,ח:8,ט:9,י:10,כ:20,ך:20,ל:30,מ:40,ם:40,נ:50,ן:50,ס:60,ע:70,פ:80,ף:80,צ:90,ץ:90,ק:100,ר:200,ש:300,ת:400};
function value(row,keys){for(const key of keys){const v=row?.[key];if(v!==undefined&&v!==null&&String(v).trim()!=="")return v}return ""}
function normalizePledgeRow(row){
 return {...row,
  date:value(row,["date","pledgeDate","dueDate","תאריך","תאריך התחייבות"]),
  year:hebrewYearLabel(value(row,["year","hebrewYear","שנה","שנה עברית"])),
  parsha:value(row,["parsha","holiday","parasha","פרשה/חג","פרשה","חג"])
 };
}
function hebrewYear(value){
 let s=String(value??"").trim().replace(/[׳״'".\s]/g,"");
 if(/^ה[א-תךםןףץ]{2,}$/.test(s))s=s.slice(1);
 if(/^\d{4}$/.test(s)){const n=Number(s);return n>=5000&&n<=6500?n:null}
 if(!s||!/^[א-תךםןףץ]+$/.test(s))return null;
 const n=[...s].reduce((sum,c)=>sum+(HEBREW_VALUES[c]||0),0);
 return n>0&&n<1000?5000+n:null;
}
function normalizeEvent(value){
 // Hebcal may return Hebrew titles with niqqud, while the Sheet stores
 // unvocalized spellings and sometimes uses פנחס instead of פינחס.
 let event=String(value??"").normalize("NFD").toLocaleLowerCase("he")
  .replace(/[\u0591-\u05C7]/g,"")
  .replace(/[׳״'".,:;()\[\]{}]/g,"").replace(/[־–—-]/g," ")
  .replace(/^פרשת\s*/,"").replace(/\s+/g," ").trim();
 const aliases={
  "פנחס":"פינחס","פינחס":"פינחס",
  "אתחנן":"ואתחנן","ואתחנן":"ואתחנן",
  "חוקת":"חקת","חקת":"חקת",
  "שלח":"שלח לך","שלח לך":"שלח לך",
  "בהלותך":"בהעלותך","בהעלותך":"בהעלותך",
  "שבועת":"שבועות","שבועות":"שבועות",
  "כי תבא":"כי תבוא","כי תבוא":"כי תבוא",
  "בחוקתי":"בחוקותי","בחוקותי":"בחוקותי",
  "אחרי קדושים":"אחרי מות קדושים","אחרי מות קדושים":"אחרי מות קדושים",
  "פרשת וזאת הברכה":"וזאת הברכה","וזאת הברכה":"וזאת הברכה",
  "שמחת תורה פב":"שמחת תורה פב",
  "שת בוקר":"שמחת תורה בוקר"
 };
 return aliases[event]||event;
}
function isValidGregorianDate(value){
 if(value===null||value===undefined||value==="")return false;
 if(value instanceof Date)return Number.isFinite(value.getTime());
 if(typeof value==="number")return value>20000&&value<100000;
 const text=String(value).trim();
 if(!text||/^(לא\s*צוין|ללא\s*תאריך|לא\s*ידוע|אין\s*תאריך|לא\s*נמסר|לא\s*צוין\s*תאריך|n\/?a|null|undefined|-)$/i.test(text))return false;
 let m;
 if((m=text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/))){
  const y=+m[1],mo=+m[2],d=+m[3],date=new Date(y,mo-1,d);
  return date.getFullYear()===y&&date.getMonth()===mo-1&&date.getDate()===d;
 }
 if((m=text.match(/^(\d{1,2})[/. \-](\d{1,2})[/. \-](\d{2,4})(?:[ T].*)?$/))){
  let y=+m[3];if(y<100)y+=y<50?2000:1900;
  const a=+m[1],b=+m[2],mo=a>12?b:a,d=a>12?a:b,date=new Date(y,mo-1,d);
  return date.getFullYear()===y&&date.getMonth()===mo-1&&date.getDate()===d;
 }
 return false;
}
function hasRealDate(row){
 const candidates=[row?.date,row?.pledgeDate,row?.dueDate,row?._displayDate,row?.["תאריך"],row?.["תאריך התחייבות"],row?.["תאריך תרומה"]];
 return candidates.some(isValidGregorianDate);
}
// Verified one-off mappings for the exact years and labels present in the
// historical export. These take precedence over the generic Hebcal lookup.
// Values are Gregorian civil dates (daytime date for daytime services;
// previous civil date for evening services).
const VERIFIED_DATES={
  5782:{
    "שלח לך":"2022-06-25",
    "שלח":"2022-06-25",
    "בהעלותך":"2022-06-18",
    "שבועות":"2022-06-05",
    "בחוקותי":"2022-05-28",
    "קדושים":"2022-05-07",
    "כי תצא":"2022-09-10",
    "כי תבוא":"2022-09-17",
    "שמחת תורה פב":"2021-09-28",
    "ראש השנה":"2021-09-07"
  },
  5783:{
    "שלח לך":"2023-06-10",
    "ראש השנה":"2022-09-26",
    "יום כיפור":"2022-10-05",
    "יום כיפור שחרית":"2022-10-05",
    "יום כיפור לילה":"2022-10-04",
    "חג הסוכות":"2022-10-10",
    "וזאת הברכה":"2022-10-17",
    "שמחת תורה לילה":"2022-10-16",
    "שמחת תורה בוקר":"2022-10-17",
    "שבת בראשית":"2022-10-22",
    "פתיחה חודש חשון":"2022-10-22",
    "הגבה גלילה":"2022-10-22",
    "לך לך":"2022-11-05",
    "וארא":"2023-01-21",
    "ויקהל פקודי":"2023-03-18",
    "פסח חג ראשון":"2023-04-06",
    "שבת פסח":"2023-04-08",
    "שביעי של פסח":"2023-04-12",
    "תזריע מצורע":"2023-04-22",
    "תזריע":"2023-04-22",
    "אחרי קדושים":"2023-04-29",
    "אחרי מות קדושים":"2023-04-29",
    "בהר בחוקותי":"2023-05-13",
    "שבועות":"2023-05-26",
    "בהעלותך":"2023-06-03",
    "שלח":"2023-06-10",
    "קורח":"2023-06-17"
  },
  5784:{
    "שלח לך":"2024-06-29",
    "בחוקותי":"2024-06-01",
    "שבועות":"2024-06-12",
    "בהעלותך":"2024-06-22",
    "שלח":"2024-06-29"
  }
};
function derivedDate(row,date){
 const [gregorianYear,month,day]=date.split("-").map(Number);
 return {...row,_derivedYear:gregorianYear,_derivedMonth:month,_derivedDay:day,
  _derivedDateLabel:[String(day).padStart(2,"0"),String(month).padStart(2,"0"),gregorianYear].join("/")};
}
function verifiedDate(year,event){
 const map=VERIFIED_DATES[year];
 if(!map)return "";
 if(map[event])return map[event];
 // These labels were entered with minor punctuation/spelling differences.
 const compact=event.replace(/\s+/g,"");
 const key=Object.keys(map).find(k=>k.replace(/\s+/g,"")===compact);
 return key?map[key]:"";
}
async function calendarForYear(year){
 // Use an explicit Gregorian range for the Hebrew year. Hebcal's month=x
 // is a Gregorian-year selector, so combining it with yt=H can omit readings.
 const gregorianStart=year-3761;
 const start=String(gregorianStart)+"-09-01";
 const end=String(gregorianStart+1)+"-10-01";
 const url=new URL("https://www.hebcal.com/hebcal");
 for(const [k,v] of Object.entries({v:"1",cfg:"json",start,end,s:"on",leyning:"off",lg:"he",i:"on"}))url.searchParams.set(k,v);
 const response=await fetch(url.toString(),{headers:{Accept:"application/json"},signal:AbortSignal.timeout(8000),cf:{cacheTtl:86400,cacheEverything:true}});
 if(!response.ok)throw new Error("HEBCAL_LOOKUP_FAILED_"+response.status);
 const payload=await response.json();
 if(!Array.isArray(payload.items))throw new Error("HEBCAL_INVALID_RESPONSE");
 return payload.items;
}
export async function addDerivedPledgeMonths(pledges){
 if(!Array.isArray(pledges)||!pledges.length)return pledges||[];
 const sourceRows=pledges.map(normalizePledgeRow);
 // A missing year may be safely inferred only when the nearest dated-year
 // records on both sides belong to the same Hebrew year.
 const explicitYears=sourceRows.map(row=>hebrewYear(row.year));
 const explicitEvents=sourceRows.map(row=>normalizeEvent(row.parsha)||null);
 const leftYears=[],rightYears=[],leftEvents=[],rightEvents=[];
 let nearest=null,nearestEvent=null;
 for(let i=0;i<sourceRows.length;i++){
  if(explicitYears[i])nearest=explicitYears[i];
  if(explicitEvents[i])nearestEvent=explicitEvents[i];
  leftYears[i]=nearest;leftEvents[i]=nearestEvent;
 }
 nearest=null;nearestEvent=null;
 for(let i=sourceRows.length-1;i>=0;i--){
  if(explicitYears[i])nearest=explicitYears[i];
  if(explicitEvents[i])nearestEvent=explicitEvents[i];
  rightYears[i]=nearest;rightEvents[i]=nearestEvent;
 }
 const normalized=sourceRows.map((row,i)=>{
  const inferredYear=!explicitYears[i]&&leftYears[i]&&leftYears[i]===rightYears[i]?leftYears[i]:null;
  const inferredEvent=!explicitEvents[i]&&leftEvents[i]&&leftEvents[i]===rightEvents[i]?leftEvents[i]:null;
  return {...row,...(inferredYear?{_lookupHebrewYear:inferredYear}:{}),...(inferredEvent?{_lookupParsha:inferredEvent}:{})};
 });
 const lookupYear=row=>hebrewYear(row.year)||row._lookupHebrewYear||null;
 const lookupEvent=row=>normalizeEvent(row.parsha)||row._lookupParsha||"";
 const requests=new Map();
 for(const row of normalized){
  if(hasRealDate(row))continue;
  const year=lookupYear(row),event=lookupEvent(row);
  if(year&&event){if(!requests.has(year))requests.set(year,new Set());requests.get(year).add(event)}
 }
 const calendars=new Map();
 await Promise.all([...requests.keys()].map(async year=>{
  try{calendars.set(year,await calendarForYear(year))}catch(error){console.error("Pledge date lookup failed",year,error?.message||"Unknown")}
 }));
 return normalized.map(row=>{
  if(hasRealDate(row))return row;
  const year=lookupYear(row),event=lookupEvent(row);
  const verified=year&&event?verifiedDate(year,event):"";
  if(verified)return derivedDate(row,verified);
  const items=year&&event?calendars.get(year):null;
  if(!items)return row;
  const matches=items.filter(item=>{
   if(!item||!item.date||!item.title)return false;
   const title=normalizeEvent(item.title);
   // Match the actual parsha title; do not reject events based on API category labels.
   return title===event||title.startsWith(event+" ")||event.startsWith(title+" ");
  });
  const dates=[...new Set(matches.map(item=>String(item.date).slice(0,10)).filter(s=>/^\d{4}-\d{2}-\d{2}$/.test(s)))].sort();
  if(!dates.length)return row;
  const first=dates[0],parts=first.split("-"),gregorianYear=Number(parts[0]),month=Number(parts[1]),day=Number(parts[2]);
  const label=[String(day).padStart(2,"0"),String(month).padStart(2,"0"),gregorianYear].join("/");
  return {...row,_derivedYear:gregorianYear,_derivedMonth:month,_derivedDay:day,_derivedDateLabel:label};
 });
}
