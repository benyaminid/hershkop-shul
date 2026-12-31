const $=id=>document.getElementById(id),esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const months=[["NISSAN","ניסן"],["IYYAR","אייר"],["SIVAN","סיוון"],["TAMUZ","תמוז"],["AV","אב"],["ELUL","אלול"],["TISHREI","תשרי"],["CHESHVAN","חשוון"],["KISLEV","כסלו"],["TEVET","טבת"],["SHEVAT","שבט"],["ADAR","אדר"],["ADAR_I","אדר א׳"],["ADAR_II","אדר ב׳"],["AMBIGUOUS_ADAR","אדר לא ידוע"]];
let data,accessData={canManage:false,members:[]};
const api=(url,opt={})=>window.HershkopAPI.request(url,opt);
function hebrewNumeral(value){let n=Number(value);if(!Number.isInteger(n)||n<=0)return String(value??"");let out="";while(n>=400){out+="ת";n-=400}if(n>=300){out+="ש";n-=300}else if(n>=200){out+="ר";n-=200}else if(n>=100){out+="ק";n-=100}if(n===15){out+="טו";n=0}else if(n===16){out+="טז";n=0}else{const tens=[[90,"צ"],[80,"פ"],[70,"ע"],[60,"ס"],[50,"נ"],[40,"מ"],[30,"ל"],[20,"כ"],[10,"י"]];for(const [v,l] of tens){if(n>=v){out+=l;n-=v}}const ones=[[9,"ט"],[8,"ח"],[7,"ז"],[6,"ו"],[5,"ה"],[4,"ד"],[3,"ג"],[2,"ב"],[1,"א"]];for(const [v,l] of ones){if(n>=v){out+=l;n-=v}}}return out}
function hebrewYear(value){const n=Number(value);return hebrewNumeral(n%1000)}
function parseHebrewNumeral(v){if(v==null||v==="")return null;const s=String(v).trim().replace(/[׳״'"\s]/g,"");if(/^\d+$/.test(s))return Number(s);const z={א:1,ב:2,ג:3,ד:4,ה:5,ו:6,ז:7,ח:8,ט:9,י:10,כ:20,ל:30,מ:40,נ:50,ס:60,ע:70,פ:80,צ:90,ק:100,ר:200,ש:300,ת:400};let n=0;for(const c of s){if(!z[c])return null;n+=z[c]}return n||null}
function markHebrew(n){const s=hebrewNumeral(n);return s.length===1?s+"׳":s.slice(0,-1)+"״"+s.slice(-1)}

function dateInputs(x,p){const g=x.gregorianDate||"",d=parseHebrewNumeral(x.hebrewDay)||"",m=x.hebrewMonth||"",y=x.hebrewYear?((parseHebrewNumeral(x.hebrewYear)||0)<5000?5000+(parseHebrewNumeral(x.hebrewYear)||0):(parseHebrewNumeral(x.hebrewYear)||0)): "",dt=g?new Date(g+"T12:00:00Z"):null,days=Array.from({length:31},(_,i)=>i+1),gm=Array.from({length:12},(_,i)=>i+1),cy=new Date().getFullYear(),ch=(()=>{const z=new Intl.DateTimeFormat("en-US-u-ca-hebrew-nu-latn",{year:"numeric",timeZone:"UTC"}).formatToParts(new Date()).find(x=>x.type==="year");return Number.parseInt(z.value,10)||new Date().getUTCFullYear()+3761})(),gy=Array.from({length:80},(_,i)=>cy-i),hy=Array.from({length:80},(_,i)=>ch-i),opts=(a,v,fmt)=>a.map(n=>"<option value=\""+n+"\" "+(String(v)===String(n)?"selected":"")+">"+(fmt?fmt(n):n)+"</option>").join(""),mo=validHebrewMonths(y||ch).map(x=>"<option value=\""+x[0]+"\" "+(m===x[0]?"selected":"")+">"+x[1]+"</option>").join("");return "<input type=\"hidden\" name=\""+p+"Sunset\" value=\""+esc(x.afterSunset||"UNKNOWN")+"\"><input type=\"hidden\" name=\""+p+"Gregorian\" value=\""+esc(g)+"\"><input type=\"hidden\" name=\""+p+"Day\" value=\""+esc(d)+"\"><input type=\"hidden\" name=\""+p+"Month\" value=\""+esc(m)+"\"><input type=\"hidden\" name=\""+p+"Year\" value=\""+esc(y)+"\"><div class=\"date-grid\"><div><div class=\"date-heading\"><h5>תאריך עברי</h5>"+("<label class='sunset-check'><input type='checkbox' name='"+p+"AfterSunset' "+(x.afterSunset==="YES"?"checked":"")+"> לאחר השקיעה</label>")+"</div></div><div class=\"date-wheel\"><label>יום<select size=\"5\" data-date=\""+p+"\" data-cal=\"h\" data-part=\"day\"><option value=\"\">יום</option>"+opts(days,d,hebrewNumeral)+"</select></label><label>חודש<select size=\"5\" data-date=\""+p+"\" data-cal=\"h\" data-part=\"month\"><option value=\"\">חודש</option>"+mo+"</select></label><label>שנה<select size=\"5\" data-date=\""+p+"\" data-cal=\"h\" data-part=\"year\"><option value=\"\">שנה</option>"+opts(hy,y,hebrewYear)+"</select></label></div></div><div><div class=\"date-heading\"><h5>תאריך לועזי</h5></div><div class=\"date-wheel\"><label>יום<select size=\"5\" data-date=\""+p+"\" data-cal=\"g\" data-part=\"day\"><option value=\"\">יום</option>"+opts(days,dt?dt.getUTCDate():"")+"</select></label><label>חודש<select size=\"5\" data-date=\""+p+"\" data-cal=\"g\" data-part=\"month\"><option value=\"\">חודש</option>"+opts(gm,dt?dt.getUTCMonth()+1:"")+"</select></label><label>שנה<select size=\"5\" data-date=\""+p+"\" data-cal=\"g\" data-part=\"year\"><option value=\"\">שנה</option>"+opts(gy,dt?dt.getUTCFullYear():"")+"</select></label></div></div></div>"}
function tribalStatusLabel(v){return ({COHEN:"כהן",LEVI:"לוי",ISRAEL:"ישראל",UNKNOWN:"לא ידוע",NOT_APPLICABLE:"לא רלוונטי"})[v]||"לא ידוע"}
function personHtml(p){return '<form class="person '+(p.role==="HEAD"?"role-head":p.role==="SPOUSE"?"role-spouse":"role-child")+'" data-id="'+esc(p.id)+'" data-pv="'+p.personVersion+'" data-bv="'+(p.birthVersion??"null")+'"><h3>'+esc(p.role==="HEAD"?"ראש המשפחה":p.role==="SPOUSE"?(p.gender==="M"?"בן זוג":p.gender==="F"?"בת זוג":"בן/בת זוג"):"ילד/ה "+(p.childIndex||""))+'</h3><div class="grid"><label>שם פרטי<input name="firstName" required maxlength="100" value="'+esc(p.firstName)+'"></label><label>שם משפחה<input name="lastName" required maxlength="100" value="'+esc(p.lastName)+'"></label><label>כינוי<input name="nickname" maxlength="100" value="'+esc(p.nickname||"")+'"></label><label>טלפון נייד<input name="phoneNumber" type="tel" inputmode="tel" autocomplete="tel" maxlength="30" placeholder="050-1234567" value="'+esc(p.phoneNumber||"")+'"></label><label>מגדר<select name="gender"><option value="M" '+(p.gender==="M"?"selected":"")+'>זכר</option><option value="F" '+(p.gender==="F"?"selected":"")+'>נקבה</option><option value="UNKNOWN" '+(p.gender==="UNKNOWN"?"selected":"")+'>לא צוין</option></select></label>'+(p.role==="HEAD"?'<label>מעמד<select name="tribalStatus" '+(p.gender==="F"?'disabled':"")+'><option value="UNKNOWN">לא ידוע</option><option value="COHEN" '+(p.tribalStatus==="COHEN"?"selected":"")+'>כהן</option><option value="LEVI" '+(p.tribalStatus==="LEVI"?"selected":"")+'>לוי</option><option value="ISRAEL" '+(p.tribalStatus==="ISRAEL"?"selected":"")+'>ישראל</option></select></label>':'<label class="tribal-status-readonly">מעמד<input type="text" value="'+esc(tribalStatusLabel(data.people.find(x=>x.role==="HEAD")?.tribalStatus||"UNKNOWN"))+'" readonly disabled aria-readonly="true"></label>')+'</div><div class="access-slot"></div><h4>יום הולדת</h4>'+dateInputs(p,"birth")+'<label class="check"><input name="publishBirthday" type="checkbox" '+(Number(p.publishBirthday)===1?"checked":"")+'> לשתף את יום ההולדת ברשימה הקהילתית</label><button type="submit">שמירת פרטי בן/בת המשפחה</button>'+(p.role==="HEAD"?"":'<button type="button" class="delete-person">הסרת איש הקשר מהמשפחה</button>'+(p.role==="CHILD"?'<button type="button" class="delete-person-permanent">מחיקה מוחלטת מהמאגר</button>':""))+'<div class="status" role="status"></div></form>'}
const hm={"Tishri":["TISHREI","תשרי"],"Heshvan":["CHESHVAN","חשוון"],"Kislev":["KISLEV","כסלו"],"Tevet":["TEVET","טבת"],"Shevat":["SHEVAT","שבט"],"Adar":["ADAR","אדר"],"Adar I":["ADAR_I","אדר א׳"],"Adar II":["ADAR_II","אדר ב׳"],"Nisan":["NISSAN","ניסן"],"Iyyar":["IYYAR","אייר"],"Iyar":["IYYAR","אייר"],"Sivan":["SIVAN","סיוון"],"Tamuz":["TAMUZ","תמוז"],"Av":["AV","אב"],"Elul":["ELUL","אלול"]};
function hparts(dt){const o={};new Intl.DateTimeFormat("en-u-ca-hebrew",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}).formatToParts(dt).forEach(x=>o[x.type]=x.value);return o}
function validHebrewMonths(y){const m=new Map(),a=Date.UTC(+y-3762,6,1),b=Date.UTC(+y-3760,9,1);for(let t=a;t<b;t+=86400000){const o=hparts(new Date(t));if(+o.year===+y&&hm[o.month])m.set(hm[o.month][0],hm[o.month][1])}return [...m.entries()]}
function validHebrewDays(y,m){const d=new Set(),a=Date.UTC(+y-3762,6,1),b=Date.UTC(+y-3760,9,1);for(let t=a;t<b;t+=86400000){const o=hparts(new Date(t));if(+o.year===+y&&hm[o.month]&&hm[o.month][0]===m)d.add(+o.day)}return [...d].sort((a,b)=>a-b)}
function findHebrew(y,m,d){const a=Date.UTC(+y-3762,6,1),b=Date.UTC(+y-3760,9,1);for(let t=a;t<b;t+=86400000){const dt=new Date(t),o=hparts(dt);if(+o.year===+y&&hm[o.month]&&hm[o.month][0]===m&&+o.day===+d)return dt.toISOString().slice(0,10)}return ""}
function put(f,p,c,v){Object.keys(v).forEach(k=>{const e=f.querySelector('[data-date="'+p+'"][data-cal="'+c+'"][data-part="'+k+'"]');if(e)e.value=String(v[k])})}
function refresh(f,p,c){const get=k=>f.querySelector('[data-date="'+p+'"][data-cal="'+c+'"][data-part="'+k+'"]'),y=get("year"),m=get("month"),d=get("day");if(c==="h"&&y){const old=m.value,v=validHebrewMonths(y.value);m.innerHTML='<option value="">חודש</option>'+v.map(x=>'<option value="'+x[0]+'">'+x[1]+'</option>').join("");m.value=v.some(x=>x[0]===old)?old:""}if(y&&m&&d){const old=d.value,v=c==="h"?validHebrewDays(y.value,m.value):Array.from({length:new Date(Date.UTC(+y.value,+m.value,0)).getUTCDate()||31},(_,i)=>i+1);d.innerHTML='<option value="">יום</option>'+v.map(n=>'<option value="'+n+'">'+(c==="h"?hebrewNumeral(n):n)+'</option>').join("");d.value=v.includes(+old)?old:""}}
function sunsetEnabled(f,p){return f.elements[p+"AfterSunset"]?.checked===true}
function syncFromCalendar(f,p,c){
 const get=k=>f.querySelector('[data-date="'+p+'"][data-cal="'+c+'"][data-part="'+k+'"]'),h=n=>f.elements[p+n];
 const v={day:get("day").value,month:get("month").value,year:get("year").value};
 if(!v.day||!v.month||!v.year)return;
 if(c==="g"){
  const dt=new Date(Date.UTC(+v.year,+v.month-1,+v.day));
  if(dt.getUTCFullYear()!==+v.year||dt.getUTCMonth()+1!==+v.month||dt.getUTCDate()!==+v.day)return;
  const hd=new Date(dt.getTime()+(sunsetEnabled(f,p)?86400000:0)),o=hparts(hd),m=hm[o.month]&&hm[o.month][0];if(!m)return;
  h("Gregorian").value=dt.toISOString().slice(0,10);h("Day").value=markHebrew(o.day);h("Month").value=m;h("Year").value=markHebrew(Number(o.year)%1000);
  put(f,p,"h",{month:m,year:o.year});refresh(f,p,"h");put(f,p,"h",{day:o.day,month:m,year:o.year});
 }else{
  const iso=findHebrew(v.year,v.month,v.day);if(!iso)return;let dt=new Date(iso+"T12:00:00Z");if(sunsetEnabled(f,p))dt=new Date(dt.getTime()-86400000);
  h("Gregorian").value=dt.toISOString().slice(0,10);h("Day").value=markHebrew(Number(v.day));h("Month").value=v.month;h("Year").value=markHebrew(Number(v.year)%1000);
  put(f,p,"g",{day:dt.getUTCDate(),month:dt.getUTCMonth()+1,year:dt.getUTCFullYear()});refresh(f,p,"g");put(f,p,"g",{day:dt.getUTCDate(),month:dt.getUTCMonth()+1,year:dt.getUTCFullYear()});
 }
}
function wireDate(el){if(el.dataset.wired)return;el.dataset.wired="1";el.onchange=()=>{const f=el.closest("form"),p=el.dataset.date,c=el.dataset.cal;refresh(f,p,c);syncFromCalendar(f,p,c)}}
function syncDate(f,p,c,v){put(f,p,c,v);refresh(f,p,c);put(f,p,c,v)}
document.addEventListener("click",e=>{const b=e.target.closest("[data-locate]");if(b){e.preventDefault();locate(b)}});
function linkHtml(l){return '<div class="relationship" data-id="'+esc(l.id)+'" data-version="'+(l.version??"")+'" data-new="'+(l.isNew?"1":"0")+'" data-active="'+(l.active===false?"0":"1")+'"><label>בן/בת המשפחה<select name="personId">'+data.people.map(p=>'<option value="'+esc(p.id)+'" '+(l.personId===p.id?"selected":"")+'>'+esc(p.firstName+" "+p.lastName)+'</option>').join("")+'</select></label><label>סוג קשר<select name="relationType"><option value="BIOLOGICAL" '+(l.relationType==="BIOLOGICAL"?"selected":"")+' >ביולוגי</option><option value="GUARDIANSHIP" '+(l.relationType==="GUARDIANSHIP"?"selected":"")+' >אפוטרופסות</option><option value="OTHER" '+(l.relationType==="OTHER"?"selected":"")+' >אחר</option></select></label><button type="button" class="remove-link secondary">הסרת קשר</button></div>'}
function deceasedHtml(d){const links=data.links.filter(x=>x.deceasedParentId===d.id);return '<form class="deceased" data-id="'+esc(d.id)+'" data-version="'+(d.version??"")+'" data-new="'+(d.isNew?"1":"0")+'"><h3>'+ "הורה שנפטר/ה"+'</h3><div class="grid"><label>תפקיד<select name="role"><option value="FATHER" '+(d.role==="FATHER"?"selected":"")+'>אב</option><option value="MOTHER" '+(d.role==="MOTHER"?"selected":"")+'>אם</option></select></label><label>שם מלא<input name="fullName" maxlength="160" required value="'+esc(d.fullName||"")+'"></label></div><h4>תאריך פטירה / אזכרה</h4>'+dateInputs(d,"death")+'<h4>קשר לבני המשפחה</h4><div class="links">'+links.map(linkHtml).join("")+'</div><button type="button" class="add-link secondary">+ הוספת קשר</button><button type="submit">שמירת פרטי האזכרה והקשרים</button><div class="status" role="status"></div></form>'}
function renderAccess(){
 const addSpouse=$("add-spouse"),saveAccess=$("save-family-access"),intro=$("family-access-intro");
 if(!accessData.canManage){
  document.querySelectorAll(".access-slot").forEach(x=>x.innerHTML="");
  document.querySelectorAll(".delete-person,.delete-person-permanent").forEach(x=>x.hidden=true);
  if(saveAccess)saveAccess.hidden=true;
  if(addSpouse)addSpouse.hidden=true;
  if(intro)intro.hidden=true;
  return;
 }
 if(saveAccess)saveAccess.hidden=false;
 document.querySelectorAll(".delete-person,.delete-person-permanent").forEach(x=>x.hidden=false);
 if(intro)intro.hidden=false;
 const byId=new Map((accessData.members||[]).map(x=>[x.personId,x]));
 data.people.forEach(p=>{
  const form=[...$("people").querySelectorAll("form.person")].find(f=>f.dataset.id===p.id);
  const slot=form?.querySelector(".access-slot");
  if(!slot)return;
  const x=byId.get(p.id)||{},fixed=p.role==="HEAD"||p.role==="SPOUSE";
  const email=x.googleEmail||x.contactEmail||(p.role==="HEAD"?accessData.currentEmail:"")||"";
  const enabled=fixed||!!x.enabled;
  slot.innerHTML='<div class="access-row" data-person-id="'+esc(p.id)+'" data-permission-id="'+esc(x.permissionId||"")+'" data-version="'+(x.version??"")+'"><label>כתובת אימייל להתחברות<input type="email" class="access-email" maxlength="254" autocomplete="email" value="'+esc(email)+'" placeholder="name@example.com"></label><label class="access-toggle '+(fixed?"access-fixed":"")+'"><input type="checkbox" class="access-enabled" '+(enabled?"checked":"")+' '+(fixed?"disabled":"")+'> התחברות וניהול הדף</label></div>';
 });
 if(addSpouse)addSpouse.hidden=data.people.some(p=>p.role==="SPOUSE");
}

let incompleteDateQueue=[];
function dateCompleteness(x){const greg=!!x.gregorianDate,heb=!!(x.hebrewDay&&x.hebrewMonth&&x.hebrewYear);return greg===heb?null:(greg?"gregorian":"hebrew")}
function monthLabel(v){return months.find(x=>x[0]===v)?.[1]||v||""}
function displayGregorian(v){if(!v)return "לא נשמר";const [y,m,d]=v.split("-");return d+"/"+m+"/"+y}
function displayHebrew(day,month,year){if(!day||!month||!year)return "לא נשמר";const n=parseHebrewNumeral(day),yr=parseHebrewNumeral(year);return (n?markHebrew(n):day)+" "+monthLabel(month)+" "+(yr?hebrewYear(yr>=5000?yr:5000+yr):year)}
function incompleteItems(){
 const items=[];
 for(const p of data.people||[]){const source=dateCompleteness(p);if(source)items.push({kind:"person",id:p.id,prefix:"birth",source,title:(p.firstName+" "+p.lastName).trim()||"בן/בת משפחה",label:"יום הולדת"});}
 for(const d of data.deceasedParents||[]){const source=dateCompleteness(d);if(source)items.push({kind:"deceased",id:d.id,prefix:"death",source,title:d.fullName||"הורה שנפטר/ה",label:"תאריך פטירה / אזכרה"});}
 return items;
}
function closeIncompleteNotice(){const el=$("incomplete-date-notice");if(el)el.remove();incompleteDateQueue.shift();showIncompleteDateNotice()}
function showIncompleteDateNotice(){
 if($("incomplete-date-notice"))return;
 const item=incompleteDateQueue[0];if(!item)return;
 const form=document.querySelector((item.kind==="person"?"#people ":"#deceased ")+'form[data-id="'+CSS.escape(item.id)+'"]');if(!form)return;
 const g=form.elements[item.prefix+"Gregorian"].value,h=displayHebrew(form.elements[item.prefix+"Day"].value,form.elements[item.prefix+"Month"].value,form.elements[item.prefix+"Year"].value);
 const saved=item.source==="gregorian"?"תאריך לועזי: "+displayGregorian(g):"תאריך עברי: "+h;
 const derived=item.source==="gregorian"?"תאריך עברי שחושב: "+h:"תאריך לועזי שחושב: "+displayGregorian(g);
 const el=document.createElement("div");el.id="incomplete-date-notice";el.className="date-notice-backdrop";el.innerHTML='<section class="date-notice" role="dialog" aria-modal="true" aria-labelledby="incomplete-date-title"><div class="date-notice-mark">!</div><h2 id="incomplete-date-title">השלמת התאריך של '+esc(item.title)+'</h2><p>ברשומת '+esc(item.label)+' של <strong>'+esc(item.title)+'</strong> שמור רק אחד מהתאריכים. התאריך השני הושלם אוטומטית לצורך הצגה, אך עדיין לא נשמר במאגר.</p><div class="date-notice-details"><div><span>הנתון השמור</span><strong>'+esc(saved)+'</strong></div><div><span>הנתון שהושלם אוטומטית</span><strong>'+esc(derived)+'</strong></div></div><p class="date-notice-note">אם הנתונים נכונים, אפשר לשמור את שני התאריכים. אם נדרשת בדיקה, אפשר לסגור את ההודעה ולהשאיר את הרשומה כפי שהיא.</p><div class="date-notice-actions"><button type="button" class="date-notice-save">שמירת הנתונים</button><button type="button" class="date-notice-review">בחינה נוספת</button></div></section>';
 document.body.appendChild(el);
 el.querySelector(".date-notice-review").onclick=closeIncompleteNotice;
 el.querySelector(".date-notice-save").onclick=async()=>{const btn=el.querySelector(".date-notice-save");btn.disabled=true;btn.textContent="שומר...";if(item.kind==="person")await savePerson({preventDefault(){},currentTarget:form});else await saveDeceased({preventDefault(){},currentTarget:form});const status=form.querySelector(".status");if(status?.textContent==="נשמר בהצלחה"){if($("incomplete-date-notice"))el.remove();showIncompleteDateNotice()}else{btn.disabled=false;btn.textContent="שמירת הנתונים"}};
}

function renderRemovedMembers(){
 const section=$("removed-members-section"),list=$("removed-members");if(!section||!list)return;
 const members=data.removedMembers||[];
 if(!accessData.canManage||!members.length){section.hidden=true;list.innerHTML="";return}
 section.hidden=false;
 list.innerHTML=members.map(p=>'<div class="removed-member" data-id="'+esc(p.id)+'" data-pv="'+Number(p.version)+'"><div class="removed-member-name"><strong>'+esc(p.firstName+" "+p.lastName)+'</strong><span>'+(p.role==="SPOUSE"?"בן/בת זוג":"ילד/ה")+'</span></div>'+(p.role==="CHILD"?'<button type="button" class="delete-person-permanent">מחיקה מוחלטת מהמאגר</button>':"")+'<div class="status" role="status"></div></div>').join("");
 list.querySelectorAll(".removed-member .delete-person-permanent").forEach(button=>button.onclick=()=>removePersonPermanently(button.closest(".removed-member"),button));
}
function render(){
 $("family-name-top").textContent="משפחת "+data.family.name;
 $("people").innerHTML=data.people.map(personHtml).join("");
 $("deceased").innerHTML=data.deceasedParents.map(deceasedHtml).join("")||'<p class="muted">לא הוזנו עדיין פרטי אזכרות.</p>';renderAccess();renderRemovedMembers();
 $("people").querySelectorAll("[data-date]").forEach(wireDate);$("deceased").querySelectorAll("[data-date]").forEach(wireDate);$("people").querySelectorAll("form").forEach(f=>{f.onsubmit=savePerson;const deleteButton=f.querySelector(".delete-person");if(deleteButton)deleteButton.onclick=()=>removePerson(f,deleteButton);const permanentButton=f.querySelector(".delete-person-permanent");if(permanentButton)permanentButton.onclick=()=>removePersonPermanently(f,permanentButton);const hasG=!!f.elements.birthGregorian.value,hasH=!!(f.elements.birthDay.value&&f.elements.birthMonth.value&&f.elements.birthYear.value);syncFromCalendar(f,"birth",hasG?"g":hasH?"h":"g");f.elements.birthAfterSunset.onchange=()=>syncFromCalendar(f,"birth","g");f.querySelector('[name="gender"]').onchange=e=>{const tribal=f.querySelector('[name="tribalStatus"]');if(tribal&&tribal.tagName==="SELECT")tribal.disabled=e.target.value==="F"}});
 $("deceased").querySelectorAll("form").forEach(f=>{f.onsubmit=saveDeceased;const hasG=!!f.elements.deathGregorian.value,hasH=!!(f.elements.deathDay.value&&f.elements.deathMonth.value&&f.elements.deathYear.value);syncFromCalendar(f,"death",hasG?"g":hasH?"h":"g");f.elements.deathAfterSunset.onchange=()=>syncFromCalendar(f,"death","g");f.querySelector(".links").addEventListener("click",e=>e.stopPropagation());f.querySelector(".links").addEventListener("change",e=>e.stopPropagation());f.querySelector(".add-link").onclick=e=>{e.preventDefault();e.stopPropagation();if(!data.people.length)return;const row={id:crypto.randomUUID(),personId:data.people[0].id,relationType:"BIOLOGICAL",active:true,isNew:true};const links=f.querySelector(".links");links.insertAdjacentHTML("beforeend",linkHtml(row));wireRemove(links.lastElementChild.querySelector(".remove-link"));};f.querySelectorAll(".remove-link").forEach(wireRemove)});
 incompleteDateQueue=incompleteItems();showIncompleteDateNotice();
}
function wireRemove(btn){btn.onclick=e=>{e.preventDefault();e.stopPropagation();const row=btn.closest(".relationship");if(row.dataset.new==="1")row.remove();else{row.dataset.active="0";row.style.opacity=".5"}}}
async function load(){const r=await Promise.all([api("/api/family/my-family"),api("/api/family/my-family/access")]);data=r[0];accessData=r[1];data.removedMembers=[];if(accessData.canManage){try{const removed=await api("/api/family/my-family/removed-members");data.removedMembers=removed.people||[]}catch{data.removedMembers=[]}}$("app").hidden=false;render()}
function datePayload(f,p){return{gregorianDate:f.get(p+"Gregorian"),hebrewDay:f.get(p+"Day"),hebrewMonth:f.get(p+"Month"),hebrewYear:f.get(p+"Year"),afterSunset:f.get(p+"AfterSunset")==="on"?"YES":"NO"}}
async function save(payload,status,button){button.disabled=true;try{await api("/api/family/my-family/update",{method:"POST",body:JSON.stringify(payload)});status.textContent="נשמר בהצלחה";await load()}catch(e){status.textContent=e.message}finally{button.disabled=false}}
async function removePersonPermanently(form,button){
 const person=[...(data.people||[]),...(data.removedMembers||[])].find(p=>p.id===form.dataset.id);if(!person||person.role==="HEAD")return;
 const fullName=(person.firstName+" "+person.lastName).trim();
 if(!window.confirm("מחיקה מוחלטת של "+fullName+"?\nהרשומה, תאריכי הלידה, הקשרים, ההרשאות, נתוני האירועים ופרטי הביקורת האישיים יימחקו מהמאגר. הפעולה בלתי הפיכה. השורה המקורית בגיליון Google וגיבויים חיצוניים אינם נמחקים בפעולה זו."))return;
 if(window.prompt("לאישור המחיקה הקלד בדיוק: מחיקה מוחלטת")!=="מחיקה מוחלטת")return;
 const status=form.querySelector(".status");button.disabled=true;status.textContent="מוחק את הרשומה לצמיתות...";
 try{
  const result=await api("/api/family/my-family/delete-member",{method:"POST",body:JSON.stringify({confirm:"DELETE_PERSON_PERMANENTLY",personId:person.id,personVersion:Number(form.dataset.pv)})});
  if(!result.deleted||!result.verified)throw Error("לא ניתן לאמת שהמחיקה הושלמה. רענן את העמוד ובדוק את הרשומה.");
  status.textContent="הרשומה נמחקה לצמיתות מהמאגר";await load();
 }catch(e){status.textContent=e.message||"לא ניתן למחוק את איש הקשר לצמיתות";button.disabled=false}
}
async function removePerson(form,button){
 const person=data.people.find(p=>p.id===form.dataset.id);if(!person||person.role==="HEAD")return;
 if(!window.confirm("להסיר את "+person.firstName+" "+person.lastName+" מהמשפחה?\nהפעולה תבטל את הרשאות ההתחברות, תסיר את פרטי יום ההולדת והקשרים הפעילים, ותנקה את פרטי הקשר האישיים. לא ניתן לבטל את הפעולה."))return;
 const status=form.querySelector(".status");button.disabled=true;status.textContent="מסיר את איש הקשר...";
 try{
  const result=await api("/api/family/my-family/remove-member",{method:"POST",body:JSON.stringify({confirm:"REMOVE_FAMILY_MEMBER",personId:person.id,personVersion:Number(form.dataset.pv)})});
  if(!result.removed)throw Error("לא ניתן לאמת את הסרת איש הקשר. רענן את העמוד ובדוק את הרשומה.");
  status.textContent="איש הקשר הוסר מהמשפחה ומהמאגר";await load();
 }catch(e){status.textContent=e.message||"לא ניתן להסיר את איש הקשר";button.disabled=false}
}
async function savePerson(e){e.preventDefault();const f=e.currentTarget,fd=new FormData(f),gender=fd.get("gender"),s=f.querySelector(".status"),b=f.querySelector("button");s.textContent="שומר...";await save({people:[{id:f.dataset.id,role:data.people.find(p=>p.id===f.dataset.id)?.role,isNew:Number(f.dataset.pv)===0,personVersion:Number(f.dataset.pv),birthVersion:f.dataset.bv==="null"?null:Number(f.dataset.bv),firstName:fd.get("firstName"),lastName:fd.get("lastName"),nickname:fd.get("nickname"),phoneNumber:fd.get("phoneNumber"),gender,tribalStatus:gender==="F"?"NOT_APPLICABLE":fd.get("tribalStatus"),publishBirthday:fd.get("publishBirthday")==="on",birth:datePayload(fd,"birth")}]},s,b)}
async function saveDeceased(e){e.preventDefault();const f=e.currentTarget,fd=new FormData(f),isNew=f.dataset.new==="1",id=f.dataset.id,s=f.querySelector(".status"),b=f.querySelector('button[type="submit"]');const deceasedParents=[{id,isNew,version:isNew?undefined:Number(f.dataset.version),role:fd.get("role"),fullName:fd.get("fullName"),...datePayload(fd,"death")}],links=[...f.querySelectorAll(".relationship")].map(row=>({id:row.dataset.id,isNew:row.dataset.new==="1",version:row.dataset.new==="1"?undefined:Number(row.dataset.version),deceasedParentId:id,personId:row.querySelector('[name="personId"]').value,relationType:row.querySelector('[name="relationType"]').value,active:row.dataset.active!=="0"}));s.textContent="שומר...";await save({deceasedParents,links},s,b)}

$("add-spouse").onclick=()=>{if(data.people.some(x=>x.role==="SPOUSE"))return;data.people.push({id:crypto.randomUUID(),role:"SPOUSE",firstName:"",lastName:data.family.name,nickname:"",gender:"F",tribalStatus:"NOT_APPLICABLE",publishBirthday:0,personVersion:0,birthVersion:null});render();const form=[...$("people").querySelectorAll("form")].find(x=>data.people.find(p=>p.id===x.dataset.id)?.role==="SPOUSE");if(form){form.scrollIntoView({behavior:"smooth",block:"center"});form.querySelector('[name="firstName"]').focus()}};
$("save-family-access").onclick=async()=>{const button=$("save-family-access"),status=$("family-access-status");button.disabled=true;status.textContent="שומר...";const members=[...$("people").querySelectorAll(".access-row")].map(row=>({personId:row.dataset.personId,permissionId:row.dataset.permissionId||null,permissionVersion:row.dataset.version===""?null:Number(row.dataset.version),email:row.querySelector(".access-email").value.trim(),enabled:row.querySelector(".access-enabled").checked}));try{await api("/api/family/my-family/access",{method:"POST",body:JSON.stringify({members})});status.textContent="נשמרו כתובות האימייל והרשאות ההתחברות";await load();$("family-access-status").textContent="נשמר בהצלחה"}catch(e){status.textContent=e.message}finally{button.disabled=false}};
$("add-child").onclick=()=>{const n=data.people.filter(x=>x.role==="CHILD").length;if(n>=9){$("child-status").textContent="ניתן להוסיף עד 9 ילדים.";return}data.people.push({id:crypto.randomUUID(),role:"CHILD",childIndex:n+1,firstName:"",lastName:data.family.name,nickname:"",gender:"UNKNOWN",tribalStatus:"UNKNOWN",publishBirthday:0,personVersion:0,birthVersion:null});render();const last=$("people").lastElementChild;last.scrollIntoView({behavior:"smooth",block:"center"});last.querySelector('[name="firstName"]').focus()};$("add-deceased").onclick=()=>{const d={id:crypto.randomUUID(),isNew:true,role:"FATHER",fullName:"",afterSunset:"UNKNOWN"};data.deceasedParents.push(d);render();$("deceased").lastElementChild.scrollIntoView({behavior:"smooth",block:"center"})};
async function init(){try{const s=await api("/api/family/auth/session");if(!s.authenticated||!["FAMILY_USER","ADMIN"].includes(s.role))throw Error("לא מורשה");await load()}catch{$("denied").hidden=false}}
init();
