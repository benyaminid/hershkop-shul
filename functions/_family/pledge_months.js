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
 let s=String(value??"").trim().replace(/[׳״'".\\s]/g,"");
 if(/^ה[א-תךםןףץ]{2,}$/.test(s))s=s.slice(1);
 if(/^\\d{4}$/.test(s)){const n=Number(s);return n>=5000&&n<=6500?n:null}
 if(!s||!/^[א-תךםןףץ]+$/.test(s))return null;
 const n=[...s].reduce((sum,c)=>sum+(HEBREW_VALUES[c]||0),0);
 return n>0&&n<1000?5000+n:null;
}
function normalizeEvent(value){
 let event=String(value??"").normalize("NFC").toLocaleLowerCase("he")
  .replace(/[׳״'".,:;()\\[\\]{}]/g,"").replace(/[־–—-]/g," ")
  .replace(/^פרשת\\s*/,"").replace(/\\s+/g," ").trim();
 if(event==="פנחס")event="פינחס";
 return event;
}
function hasRealDate(row){
 const candidates=[row?.date,row?.pledgeDate,row?.dueDate,row?._displayDate,row?.["תאריך"],row?.["תאריך התחייבות"]];
 return candidates.some(value=>{
  const text=String(value??"").trim().toLocaleLowerCase("he");
  return text!==""&&!/^(לא\\s*צוין|ללא\\s*תאריך|לא\\s*ידוע|אין\\s*תאריך|לא\\s*נמסר|לא\\s*צוין\\s*תאריך|n\\/?a|null|undefined|-)$/i.test(text);
 });
}
async function calendarForYear(year){
 const url=new URL("https://www.hebcal.com/hebcal");
 for(const [k,v] of Object.entries({v:"1",cfg:"json",year:String(year),yt:"H",month:"x",maj:"on",min:"on",ss:"on",s:"on",lg:"he",i:"on"}))url.searchParams.set(k,v);
 const response=await fetch(url.toString(),{headers:{Accept:"application/json"},cf:{cacheTtl:86400,cacheEverything:true}});
 if(!response.ok)throw new Error("HEBCAL_LOOKUP_FAILED");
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
   if(!item||!item.date||!item.title||!["parashat","holiday"].includes(item.category))return false;
   const title=normalizeEvent(item.title);
   return title===event||title.startsWith(event+" ")||event.startsWith(title+" ");
  });
  const dates=[...new Set(matches.map(item=>String(item.date).slice(0,10)).filter(s=>/^\\d{4}-\\d{2}-\\d{2}$/.test(s)))].sort();
  if(!dates.length)return row;
  const first=dates[0],parts=first.split("-"),gregorianYear=Number(parts[0]),month=Number(parts[1]),day=Number(parts[2]);
  if(dates.some(date=>{const p=date.split("-");return Number(p[0])!==gregorianYear||Number(p[1])!==month}))return row;
  const label=[String(day).padStart(2,"0"),String(month).padStart(2,"0"),gregorianYear].join("/");
  return {...row,_derivedYear:gregorianYear,_derivedMonth:month,_derivedDay:day,_derivedDateLabel:label};
 });
}
