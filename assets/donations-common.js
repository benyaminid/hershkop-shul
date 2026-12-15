/* Shared rendering and date helpers for the two family donation views. */
window.HershkopDonations=(function(){
"use strict";

const money=n=>new Intl.NumberFormat("he-IL",{style:"currency",currency:"ILS",maximumFractionDigits:2}).format(Number(n)||0);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function dateParts(value){const s=String(value??"").trim();let m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);if(m){const p={y:+m[1],mo:+m[2],d:+m[3]};return validDate(p)?p:null}m=s.match(/^(\d{1,2})[/.\\-](\d{1,2})[/.\\-](\d{2,4})$/);if(m){let y=+m[3];if(y<100)y+=y<50?2000:1900;const p={d:+m[1],mo:+m[2],y};return validDate(p)?p:null}const d=new Date(s);if(!Number.isNaN(d.getTime()))return{y:d.getUTCFullYear(),mo:d.getUTCMonth()+1,d:d.getUTCDate()};return null}
function validDate(p){const d=new Date(Date.UTC(p.y,p.mo-1,p.d));return p.mo>=1&&p.mo<=12&&p.d>=1&&d.getUTCFullYear()===p.y&&d.getUTCMonth()+1===p.mo&&d.getUTCDate()===p.d}
function dateKey(value){const p=dateParts(value);return p?Date.UTC(p.y,p.mo-1,p.d):0}
function formatDate(value){const p=dateParts(value);return p?[String(p.d).padStart(2,"0"),String(p.mo).padStart(2,"0"),String(p.y).slice(-2)].join("/") :String(value??"")}
function item(x,kind){const details=kind==="donation"?[x.paymentMethod?'<div class="muted"><strong>צורת תשלום:</strong> '+esc(String(x.paymentMethod).replace(/^לינק משולם$/,"לינק"))+'</div>':"",x.notes?'<div class="muted"><strong>הערות:</strong> '+esc(x.notes)+'</div>':""].filter(Boolean).join(""):[x.year,x.parsha,x.refreshment,x.notes].filter(Boolean).map(esc).join(" · ");return '<article class="item"><div class="row"><strong>'+esc(x.name)+'</strong><span class="amount">'+money(x.amount)+'</span></div><div class="row muted"><span>'+esc(formatDate(x.date))+'</span></div>'+(kind==="donation"?details:'<div class="muted">'+details+'</div>')+'</article>'}

return {money,esc,dateParts,validDate,dateKey,formatDate,item};
})();
