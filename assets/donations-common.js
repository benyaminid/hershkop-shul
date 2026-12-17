/* Shared rendering and date helpers for the two family donation views. */
window.HershkopDonations=(function(){
"use strict";

const money=n=>new Intl.NumberFormat("he-IL",{style:"currency",currency:"ILS",maximumFractionDigits:2}).format(Number(n)||0);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function dateParts(value){
 if(value===null||value===undefined||value==="")return null;
 let d=null;
 if(typeof value==="number"&&value>20000&&value<100000){d=new Date(Date.UTC(1899,11,30)+value*86400000)}
 else{
  const s=String(value).trim();let m;
  if(/^\d{5}(?:\.0+)?$/.test(s)){const serial=Number(s);if(serial>20000&&serial<100000)d=new Date(Date.UTC(1899,11,30)+serial*86400000)}
  if(!d&&(m=s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?)?.*$/))){d=new Date(+m[1],+m[2]-1,+m[3],+(m[4]||0),+(m[5]||0),+(m[6]||0));if(d.getFullYear()!==+m[1]||d.getMonth()!==+m[2]-1||d.getDate()!==+m[3])d=null}
  if(!d&&(m=s.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/))){let y=+m[3];if(y<100)y+=y<50?2000:1900;const first=+m[1],second=+m[2],mo=first>12?second:first,day=first>12?first:second;d=new Date(y,mo-1,day,+(m[4]||0),+(m[5]||0),+(m[6]||0));if(d.getFullYear()!==y||d.getMonth()!==mo-1||d.getDate()!==day)d=null}
  if(!d){const t=Date.parse(s);if(Number.isFinite(t))d=new Date(t)}
 }
 if(!d||Number.isNaN(d.getTime()))return null;
 return {y:d.getFullYear(),mo:d.getMonth()+1,d:d.getDate(),h:d.getHours(),mi:d.getMinutes(),s:d.getSeconds(),hasTime:/[T ]\d{1,2}:\d{2}/.test(String(value))};
}
function validDate(p){if(!p||!Number.isInteger(p.y)||!Number.isInteger(p.mo)||!Number.isInteger(p.d))return false;const d=new Date(Date.UTC(p.y,p.mo-1,p.d));return p.mo>=1&&p.mo<=12&&p.d>=1&&d.getUTCFullYear()===p.y&&d.getUTCMonth()+1===p.mo&&d.getUTCDate()===p.d}
function dateKey(value){
 if(value&&typeof value==="object"){
  for(const key of ["date","createdAt","created_at","timestamp","תאריך","תאריך תרומה","תאריך התחייבות"]){
   if(value[key]!==undefined&&value[key]!==null&&String(value[key]).trim()!==""){
    const p=dateParts(value[key]);if(p)return new Date(p.y,p.mo-1,p.d,p.h,p.mi,p.s).getTime();
   }
  }
  if(Number.isInteger(value._derivedYear)&&Number.isInteger(value._derivedMonth))return Date.UTC(value._derivedYear,value._derivedMonth-1,Number.isInteger(value._derivedDay)?value._derivedDay:1);
  return 0;
 }
 const p=dateParts(value);return p?new Date(p.y,p.mo-1,p.d,p.h,p.mi,p.s).getTime():0;
}
function formatDate(value){const p=dateParts(value);if(!p)return String(value??"");const date=[String(p.d).padStart(2,"0"),String(p.mo).padStart(2,"0"),String(p.y).slice(-2)].join("/");return p.hasTime?date+" "+String(p.h).padStart(2,"0")+":"+String(p.mi).padStart(2,"0")+(p.s?":"+String(p.s).padStart(2,"0"):""):date}
function item(x,kind){const parsedDate=dateParts(x.date);const displayDate=parsedDate?formatDate(x.date):(x._derivedDateLabel||"ללא תאריך");const details=kind==="donation"?[x.paymentMethod?'<div class="muted"><strong>צורת תשלום:</strong> '+esc(String(x.paymentMethod).replace(/^לינק משולם$/,"לינק"))+'</div>':"",x.notes?'<div class="muted"><strong>הערות:</strong> '+esc(x.notes)+'</div>':""].filter(Boolean).join(""):[x.year,x.parsha,x.refreshment,x.notes].filter(Boolean).map(esc).join(" · ");return '<article class="item"><div class="row"><strong>'+esc(x.name)+'</strong><span class="amount">'+money(x.amount)+'</span></div>'+(x.pendingAssignment?'<div class="muted"><strong>ממתינה לשיוך למשתמש</strong></div>':'')+'<div class="row muted"><span>'+esc(displayDate)+'</span></div>'+(kind==="donation"?details:'<div class="muted">'+details+'</div>')+'</article>'}

return {money,esc,dateParts,validDate,dateKey,formatDate,item};
})();
