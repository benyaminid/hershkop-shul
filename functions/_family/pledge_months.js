const HEBREW_VALUES={א:1,ב:2,ג:3,ד:4,ה:5,ו:6,ז:7,ח:8,ט:9,י:10,כ:20,ך:20,ל:30,מ:40,ם:40,נ:50,ן:50,ס:60,ע:70,פ:80,ף:80,צ:90,ץ:90,ק:100,ר:200,ש:300,ת:400};
function value(row,keys){for(const key of keys){const v=row?.[key];if(v!==undefined&&v!==null&&String(v).trim()!=="")return v}return ""}
function normalizePledgeRow(row){
 return {...row,
  date:value(row,["date","pledgeDate","dueDate","תאריך","תאריך התחייבות"]),
  year:value(row,["year","hebrewYear","שנה","שנה עברית"]),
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
  "שלח":"שלח לך","שלח לך":"שלח לך"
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
async function calendarForYear(year){
 // Use an explicit Gregorian range for the Hebrew year. Hebcal's month=x
 // is a Gregorian-year selector, so combining it with yt=H can omit readings.
 const gregorianStart=year-3761;
 const start=String(gregorianStart)+"-09-01";
 const end=String(gregorianStart+1)+"-10-01";
 const url=new URL("https://www.hebcal.com/hebcal");
 for(const [k,v] of Object.entries({v:"1",cfg:"json",start,end,s:"on",leyning:"off",lg:"he",i:"on"}))url.searchParams.set(k,v);
 const response=await fetch(url.toString(),{headers:{Accept:"application/json"},cf:{cacheTtl:86400,cacheEverything:true}});
 if(!response.ok)throw new Error("HEBCAL_LOOKUP_FAILED_"+response.status);
 const payload=await response.json();
 if(!Array.isArray(payload.items))throw new Error("HEBCAL_INVALID_RESPONSE");
 return payload.items;
}
export async function addDerivedPledgeMonths(pledges){
 if(!Array.isArray(pledges)||!pledges.length)return pledges||[];
 const normalized=pledges.map(normalizePledgeRow),requests=new Map();
 for(const row of normalized){
  if(hasRealDate(row))continue;
  const year=hebrewYear(row.year),event=normalizeEvent(row.parsha);
  if(year&&event){if(!requests.has(year))requests.set(year,new Set());requests.get(year).add(event)}
 }
 const calendars=new Map();
 await Promise.all([...requests.keys()].map(async year=>{
  try{calendars.set(year,await calendarForYear(year))}catch(error){console.error("Pledge date lookup failed",year,error?.message||"Unknown")}
 }));
 return normalized.map(row=>{
  if(hasRealDate(row))return row;
  const year=hebrewYear(row.year),event=normalizeEvent(row.parsha),items=year&&event?calendars.get(year):null;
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
