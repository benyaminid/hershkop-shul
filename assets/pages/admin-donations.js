(()=>{"use strict";
const $=id=>document.getElementById(id);let data=null;
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=v=>new Intl.NumberFormat("he-IL",{style:"currency",currency:"ILS",maximumFractionDigits:2}).format(Number(v)||0);
const totalMoney=v=>new Intl.NumberFormat("he-IL",{style:"currency",currency:"ILS",maximumFractionDigits:0}).format(Number(v)||0);
const labels={name:"שם",fullName:"שם מלא",person:"שם",amount:"סכום",sum:"סכום",value:"סכום",date:"תאריך",createdAt:"תאריך יצירה"};
const monthNames=["ינואר","פברואר","מרץ","אפריל","מאי","יוני","יולי","אוגוסט","ספטמבר","אוקטובר","נובמבר","דצמבר"];
function parseDate(value){
 if(value===null||value===undefined||value==="")return null;
 if(typeof value==="number"&&value>20000&&value<100000){const d=new Date(Date.UTC(1899,11,30)+value*86400000);return isNaN(d)?null:d}
 const s=String(value).trim();let m;
 if(/^\d{5}(?:\.0+)?$/.test(s)){const serial=Number(s);if(serial>20000&&serial<100000){const d=new Date(Date.UTC(1899,11,30)+serial*86400000);return isNaN(d)?null:d}}
 if((m=s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/))){const y=+m[1],month=+m[2],day=+m[3],d=new Date(y,month-1,day);return isNaN(d)||d.getFullYear()!==y||d.getMonth()!==month-1||d.getDate()!==day?null:d}
 if((m=s.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/))){let y=+m[3];if(y<100)y+=y<50?2000:1900;const first=+m[1],second=+m[2],month=first>12?second:first,day=first>12?first:second,hour=+(m[4]||0),minute=+(m[5]||0),secondPart=+(m[6]||0),d=new Date(y,month-1,day,hour,minute,secondPart);return isNaN(d)||d.getFullYear()!==y||d.getMonth()!==month-1||d.getDate()!==day?null:d}
 const t=Date.parse(s);if(!Number.isFinite(t))return null;const d=new Date(t);return isNaN(d)?null:d;
}
function rowDate(row){const preferred=["date","createdAt","created_at","timestamp","תאריך","תאריך תרומה","תאריך התחייבות","_displayDate"];for(const k of preferred){if(row[k]!==undefined){const d=parseDate(row[k]);if(d)return d}}for(const [k,v] of Object.entries(row)){if(k.toLowerCase().includes("date")||k.toLowerCase().includes("time")||k.includes("תאריך")){const d=parseDate(v);if(d)return d}}return null}
function rowPeriod(row){const d=rowDate(row);if(d)return {year:String(d.getFullYear()),month:String(d.getMonth()+1).padStart(2,"0"),sort:d.getTime()};if(Number.isInteger(row._derivedYear)&&Number.isInteger(row._derivedMonth))return {year:String(row._derivedYear),month:String(row._derivedMonth).padStart(2,"0"),sort:Date.UTC(row._derivedYear,row._derivedMonth-1,Number.isInteger(row._derivedDay)?row._derivedDay:1)};return {year:"ללא תאריך",month:"00",sort:0}}
function detailRows(row){return Object.entries(row).filter(([k])=>!k.startsWith("_")).map(([k,v])=>{const value=typeof v==="object"&&v!==null?JSON.stringify(v):String(v??"");return "<dt>"+esc(labels[k]||k)+"</dt><dd>"+esc(value||"לא צוין")+"</dd>"}).join("")}
function recordHtml(row){const d=rowDate(row),dateText=d?d.toLocaleString("he-IL"):(row._derivedDateLabel||row._displayDate||"ללא תאריך");return '<details class="record"><summary><span class="record-name">'+esc(row._displayName||"ללא שם")+'</span><span class="record-amount">'+money(row._displayAmount)+'</span><span class="record-meta">'+esc(dateText)+'</span></summary><div class="record-body"><dl>'+detailRows(row)+'</dl></div></details>'}
function renderList(rows,target){
 const q=$("search").value.trim().toLocaleLowerCase("he");
 const filtered=rows.filter(row=>!q||Object.entries(row).some(([k,v])=>!k.startsWith("_")&&String(v??"").toLocaleLowerCase("he").includes(q)));
 const groups=new Map();
 filtered.forEach(row=>{const p=rowPeriod(row),key=p.year+"-"+p.month;if(!groups.has(key))groups.set(key,{year:p.year,month:p.month,rows:[],latestSort:p.sort});const group=groups.get(key);group.rows.push(row);group.latestSort=Math.max(group.latestSort,p.sort)});
 // Sort every record by its actual Gregorian date (including the derived day),
 // then order month groups by the newest exact date they contain.
 groups.forEach(g=>g.rows.sort((a,b)=>rowPeriod(b).sort-rowPeriod(a).sort));
 const ordered=Array.from(groups.values()).sort((a,b)=>b.latestSort-a.latestSort);
 const years=new Map();ordered.forEach(g=>{if(!years.has(g.year))years.set(g.year,[]);years.get(g.year).push(g)});
 const html=Array.from(years.entries()).map(([year,months])=>'<details class="year-group"><summary><span>'+esc(year==="ללא תאריך"?year:"שנת "+year)+'</span><span>'+months.reduce((n,m)=>n+m.rows.length,0)+' רשומות</span></summary><div class="month-list">'+months.map(g=>'<details class="month-group"><summary><span>'+esc(g.month==="00"?"ללא חודש":monthNames[Number(g.month)-1])+'</span><span>'+g.rows.length+' רשומות</span></summary><div class="record-list">'+g.rows.map(recordHtml).join("")+'</div></details>').join("")+'</div></details>').join("");
 $(target).innerHTML=html||'<p class="status">לא נמצאו רשומות מתאימות.</p>';
}
function outstandingDebtors(){
 const normalize=s=>String(s||"").normalize("NFC").trim().replace(/\\s+/g," ").toLocaleLowerCase("he");
 return (data.calculations||[]).map(calc=>{
  const name=String(calc.name||"").trim(),key=normalize(name);
  const pledges=data.pledges.filter(row=>normalize(row.name||row._displayName)===key);
  const donations=data.donations.filter(row=>normalize(row.name||row._displayName)===key);
  return {name,pledges:Number(calc.pledgeTotal)||0,donations:Number(calc.donationTotal)||0,debt:Number(calc.balance)||0,pledgeRows:pledges,donationRows:donations};
 }).filter(p=>p.debt>0.009).sort((a,b)=>b.debt-a.debt||a.name.localeCompare(b.name,"he"));
}
function debtorDetailsHtml(rows,title){
 const ordered=[...rows].sort((a,b)=>rowPeriod(b).sort-rowPeriod(a).sort);
 return '<div class="debtor-detail-section"><strong>'+title+' ('+ordered.length+')</strong>'+ (ordered.length?'<div class="debtor-records">'+ordered.map(recordHtml).join("")+'</div>':'<p class="debt-empty">אין רשומות.</p>')+'</div>';
}
function renderOutstandingDebtors(){
 const target=$("outstanding-debt-list"),people=outstandingDebtors();
 const outstandingTotal=people.reduce((sum,person)=>sum+person.debt,0);
 $("pledge-total").textContent=totalMoney(outstandingTotal);
 $("pledge-count").textContent=people.length+" חייבים";
 target.innerHTML=people.length?'<strong>רשימת החייבים ('+people.length+')</strong><ol>'+people.map((p,i)=>'<li><details class="debtor-detail"><summary class="debt-row"><span>'+esc(p.name)+'</span><strong>'+money(p.debt)+'</strong></summary><div class="debtor-detail-body"><div class="debtor-balance">יתרה לתשלום: <strong>'+money(p.debt)+'</strong></div>'+debtorDetailsHtml(p.pledgeRows,"פירוט התחייבויות")+debtorDetailsHtml(p.donationRows,"תרומות שנזקפו לזכותו")+'</div></details></li>').join("")+'</ol>':'<p class="debt-empty">אין כרגע יתרות התחייבות לתשלום.</p>';
}
function progressStatus(value){
 const s=String(value??"").normalize("NFC").trim();
 if(/^ללא\s+הגבלה$/i.test(s))return "active";
 const m=s.match(/^(\d+)\s*\/\s*(\d+)$/);
 if(!m)return "unknown";
 return Number(m[1])>=Number(m[2])?"completed":"active";
}
function standingOrderSummary(){
 const rows=data.standingOrders||[];
 const active=rows.filter(r=>progressStatus(r.paymentProgress)==="active");
 const completed=rows.filter(r=>progressStatus(r.paymentProgress)==="completed");
 $("standing-active-count").textContent=active.length+" הוראות פעילות";
 $("standing-active-total").textContent=totalMoney(active.reduce((s,r)=>s+(Number(r.amount)||0),0));
 $("standing-completed-count").textContent=completed.length+" הוראות שהסתיימו";
 $("standing-completed-total").textContent=totalMoney(completed.reduce((s,r)=>s+(Number(r.amount)||0),0));
 $("standing-completed-toggle").setAttribute("aria-expanded",String(!$("standing-completed-list").hidden));
 const people=new Map();
 completed.forEach(r=>{
  const key=r.personId||r.phone||r.customerName||"unknown";
  if(!people.has(key))people.set(key,{name:r.personName||r.familyName||r.customerName||"איש קשר",orders:[]});
  people.get(key).orders.push(r);
 });
 $("standing-completed-list").innerHTML=completed.length?'<strong>אנשי קשר והוראות שהסתיימו ('+completed.length+')</strong>'+Array.from(people.values()).map(p=>'<details class="standing-order-person"><summary><span>'+esc(p.name)+'</span><span>'+p.orders.length+' הוראות</span></summary><div class="standing-order-list">'+p.orders.map(o=>'<article class="standing-order-row"><div><strong>'+money(o.amount)+'</strong><span>'+esc(o.customerName||"")+'</span></div><small>סבב חיוב אחרון: '+esc(o.paymentProgress||"לא צוין")+'</small><small>'+esc(o.phone||"")+(o.email?" · "+esc(o.email):"")+'</small></article>').join("")+'</div></details>').join(""):'<p class="debt-empty">לא נמצאו הוראות קבע שהגיעו למכסה.</p>';
}
function renderPendingDonations(){
 const rows=[...(data.donationNameIssues||[])].sort((a,b)=>rowPeriod(b).sort-rowPeriod(a).sort||Number(b.__sourceRow||0)-Number(a.__sourceRow||0));
 const target=$("donations-list"),count=$("pending-donations-count");
 count.textContent="("+rows.length+" ממתינות לשיוך)";
 if(!rows.length)return;
 const html='<section class="pending-donations-section" style="margin:0 0 14px;padding:0 0 12px;border-bottom:1px solid #344765"><h3 class="section-title" style="margin-top:12px">תרומות שממתינות לשיוך ('+rows.length+')</h3><div class="record-list">'+rows.map(row=>'<details class="record"><summary><span class="record-name">שורה '+esc(row.__sourceRow||"")+' · ממתינה לשיוך</span><span class="record-amount">'+money(row._displayAmount)+'</span><span class="record-meta">'+esc(row.__nameCellDisplay||"שגיאה בשדה שם מלא")+'</span></summary><div class="record-body"><dl>'+detailRows(row)+'</dl></div></details>').join("")+'</div></section>';
 target.insertAdjacentHTML("afterbegin",html);
}
function renderStandingOrders(){
 const target=$("standing-orders-list"),rows=data.standingOrders||[],q=$("search").value.trim().toLocaleLowerCase("he"),filtered=rows.filter(r=>!q||[r.customerName,r.personName,r.familyName,r.phone,r.email,r.paymentProgress,String(r.amount)].some(v=>String(v??"").toLocaleLowerCase("he").includes(q)));
 const people=new Map();filtered.forEach(r=>{const key=r.personId||r.phone||r.customerName||r.id;if(!people.has(key))people.set(key,{personName:r.personName||r.customerName,familyName:r.familyName,orders:[]});people.get(key).orders.push(r)});
 const html=Array.from(people.values()).map(p=>"<details class=\"standing-order-person\"><summary><span>"+esc(p.personName||p.familyName||"איש קשר")+"</span><span>"+p.orders.length+" הוראות</span></summary><div class=\"standing-order-list\">"+p.orders.map(o=>"<article class=\"standing-order-row\"><div><strong>"+money(o.amount)+"</strong><span>"+esc(o.customerName||"")+"</span></div><small>התקדמות: "+esc(o.paymentProgress||"לא צוין")+" · "+esc(o.phone||"")+"</small><small>"+esc(o.email||"")+"</small></article>").join("")+"</div></details>").join("");
 target.innerHTML=html||"<p class=\"status\">לא נמצאו הוראות קבע מתאימות.</p>";
 $("standing-orders-count").textContent=filtered.length+" הוראות · "+people.size+" אנשי קשר";
 standingOrderSummary();
}
async function render(){const s=data.summary;$("donation-total").textContent=totalMoney(s.donationTotal);$("pledge-total").textContent=totalMoney(s.pledgeTotal);$("donation-count").textContent=s.donationCount+" רשומות";$("pledge-count").textContent=s.pledgeCount+" רשומות";$("updated").textContent="עודכן: "+new Date(data.updatedAt).toLocaleString("he-IL")+(data.standingOrdersFromSheet?" · כל שלושת הגיליונות נקראו מ-Google Sheets":" · הוראות קבע עדיין נטענות מ-D1; יש לעדכן את Apps Script");renderList(data.donations.filter(row=>!row.__nameCellError),"donations-list");renderPendingDonations();renderList(data.pledges,"pledges-list");renderOutstandingDebtors();renderStandingOrders()}
async function load(){const b=$("refresh");if(b)b.disabled=true;$("gate").hidden=false;$("gate").textContent="טוען נתוני תרומות והתחייבויות...";try{const r=await fetch("/api/family/auth/session",{credentials:"same-origin",cache:"no-store"}),s=await r.json();if(!r.ok||!s.authenticated||s.role!=="ADMIN")throw Error("העמוד זמין למנהלי האתר בלבד. התחבר תחילה דרך ניהול האתר.");const response=await fetch("/api/admin/donations",{credentials:"same-origin",cache:"no-store",signal:AbortSignal.timeout(25000)}),result=await response.json();if(!response.ok){const d=result.diagnostic;const extra=d?"\nשלב: "+d.stage+"\nפרטים: "+d.detail:"";throw Error((result.error||"לא ניתן לטעון נתונים")+extra)}if(!Array.isArray(result.donations)||!Array.isArray(result.pledges)||!Array.isArray(result.standingOrders)||!Array.isArray(result.calculations)||!result.summary)throw Error("השרת החזיר נתונים במבנה לא תקין.");data=result;$("gate").hidden=true;$("content").hidden=false;await render()}catch(e){$("gate").innerHTML='<p class="muted error">'+esc(e.message)+'</p><a class="btn" href="./admin.html">מעבר להתחברות מנהלים</a>'}finally{if(b)b.disabled=false}}
$("pledge-total-toggle").addEventListener("click",()=>{const list=$("outstanding-debt-list"),open=list.hidden;list.hidden=!open;$("pledge-total-toggle").setAttribute("aria-expanded",String(open))});$("standing-completed-toggle").addEventListener("click",()=>{const list=$("standing-completed-list"),open=list.hidden;list.hidden=!open;$("standing-completed-toggle").setAttribute("aria-expanded",String(open))});$("refresh").addEventListener("click",load);$("search").addEventListener("input",()=>{if(data)render()});load();
})();