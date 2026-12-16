const $=id=>document.getElementById(id),esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const api=(url,opt={})=>window.HershkopAPI.request(url,opt);
function personName(p){return[p.firstName,p.lastName].filter(Boolean).join(" ")}
function familyCard(f){
 const head=f.people.find(p=>p.role==="HEAD"),displayName=[f.name,head?.firstName].filter(Boolean).join(" · ");
 const people=f.people.map(p=>{
  const perm=f.permissions.find(x=>x.personId===p.id),email=perm?.googleEmail||perm?.contactEmail||"",fixed=p.role==="HEAD"||p.role==="SPOUSE",enabled=fixed||!!(perm&&perm.approvalStatus==="APPROVED"&&Number(perm.active)===1&&Number(perm.canManageFamily)===1);
  return '<div class="person" data-person-id="'+esc(p.id)+'" data-permission-id="'+esc(perm?.id||"")+'" data-version="'+(perm?Number(perm.version):"")+'"><div class="person-title"><b>'+esc(p.role==="HEAD"?"ראש בית אב":p.role==="SPOUSE"?"בן/בת זוג":"ילד/ה "+(p.childIndex||""))+': '+esc(personName(p))+'</b><span class="muted">· '+esc(p.gender==="M"?"זכר":p.gender==="F"?"נקבה":"לא צוין")+'</span>'+(p.phoneNumber?'<span class="tag">טלפון: '+esc(p.phoneNumber)+'</span>':'<span class="muted">טלפון: לא מופיע במאגר</span>')+(p.role==="HEAD"&&p.gender==="M"?'<span class="tag">מעמד: '+esc(({COHEN:"כהן",LEVI:"לוי",ISRAEL:"ישראל",UNKNOWN:"לא ידוע"})[p.tribalStatus]||"לא ידוע")+'</span>':"")+'</div><div class="person-fields"><label>כתובת אימייל<input class="member-email" type="email" maxlength="254" autocomplete="email" value="'+esc(email)+'" placeholder="name@example.com"></label><label class="login-toggle"><input class="member-enabled" type="checkbox" '+(enabled?"checked":"")+' '+(fixed?"disabled":"")+'> התחברות וניהול הדף</label></div></div>';
 }).join("");
 const searchValues=[f.id,...f.people.flatMap(p=>[p.id,p.firstName,p.lastName,p.phoneNumber,p.nickname]),...f.permissions.flatMap(p=>[p.contactEmail,p.googleEmail]),...f.mappings.flatMap(m=>[m.sourceAnchor,m.sourceRow])].filter(Boolean).join(" ");
 return '<details class="family" data-id="'+esc(f.id)+'" data-search="'+esc(searchValues)+'"><summary><span>'+esc(displayName)+'</span></summary><div class="family-body"><h3>בני המשפחה והרשאות גישה</h3>'+people+'<div class="family-actions"><button class="save">שמירת פרטי התחברות</button><button type="button" class="delete-family">מחיקת משפחה</button></div><div class="status" role="status"></div></div></details>';
}
function renderReport(d){
 const t=d.totals||{},fmt=n=>Number(n||0).toLocaleString("he-IL");
 const roleNames={HEAD:"ראשי בתי אב",SPOUSE:"בני ובנות זוג",CHILD:"ילדים"};
 const rows=Array.isArray(d.roles)?d.roles:(Array.isArray(d.roles?.results)?d.roles.results:[]);
 const roleRows=rows.map(r=>{
  const code=String(r.roleCode??r.role??r["p.role"]??"").trim().toUpperCase();
  const label=roleNames[code]||"תפקיד לא מזוהה";
  const people=Number(r.people||0),fieldText=(filled,total)=>Number(filled||0)>=total&&total>0?"פרטים מלאים":fmt(filled)+" / "+fmt(total-Number(filled||0)),birthText=Number(r.birthComplete||0)>=people&&Number(r.birthPartial||0)===0&&Number(r.birthMissing||0)===0&&people>0?"פרטים מלאים":fmt(r.birthComplete)+" / "+fmt(r.birthPartial)+" / "+fmt(r.birthMissing);
  return '<tr><th scope="row">'+label+'</th><td>'+fmt(people)+'</td><td>'+fieldText(r.firstFilled,people)+'</td><td>'+fieldText(r.lastFilled,people)+'</td><td>'+fieldText(r.phoneFilled,people)+'</td><td>'+fieldText(r.genderFilled,people)+'</td><td>'+birthText+'</td></tr>';
 }).join("");
 const reportWrap=$("report-content").querySelector(".report-table-wrap"),savedScrollLeft=reportWrap?reportWrap.scrollLeft:0,savedScrollTop=reportWrap?reportWrap.scrollTop:0;
 $("report-content").innerHTML='<div class="report-grid"><div class="report-stat"><span>חברי קהילה פעילים</span><b>'+fmt(t.people)+'</b></div><div class="report-stat"><span>מילוי מלא של כל הפרטים</span><b>'+fmt(t.fullyComplete)+'</b></div><div class="report-stat"><span>חסרים פרטים כלשהם</span><b>'+fmt(t.peopleWithMissing)+'</b></div><div class="report-stat"><span>סה"כ שדות חסרים / חלקיים</span><b>'+fmt(t.missingFields)+'</b></div></div><h3>פירוט לפי תפקיד</h3><div class="report-table-wrap" role="region" aria-label="פירוט מילוי פרטים לפי תפקיד, ניתן לגלילה לרוחב" tabindex="0"><table class="report-table"><thead><tr><th>קבוצה</th><th>מספר חברים</th><th>שם פרטי מלא / חסר</th><th>שם משפחה מלא / חסר</th><th>טלפון מלא / חסר</th><th>מגדר מלא / חסר</th><th>תאריך לידה מלא / חלקי / חסר</th></tr></thead><tbody>'+roleRows+'</tbody></table></div><h3>סיכום שדות בכלל הקהילה</h3><ul><li>שם פרטי: '+fmt(t.firstFilled)+' מלאים, '+fmt(t.firstMissing)+' חסרים.</li><li>שם משפחה: '+fmt(t.lastFilled)+' מלאים, '+fmt(t.lastMissing)+' חסרים.</li><li>טלפון: '+fmt(t.phoneFilled)+' מלאים, '+fmt(t.phoneMissing)+' חסרים.</li><li>כינוי: '+fmt(t.nicknameFilled)+' מלאים, '+fmt(t.nicknameMissing)+' חסרים.</li><li>מגדר: '+fmt(t.genderFilled)+' מלאים, '+fmt(t.genderMissing)+' חסרים.</li><li>תאריכי לידה: '+fmt(t.birthComplete)+' מלאים, '+fmt(t.birthPartial)+' חלקיים, '+fmt(t.birthMissing)+' חסרים, '+fmt(t.birthNeedsReview)+' דורשים בדיקה.</li></ul><h3>שינוי לעומת מדידת הבסיס</h3><ul><li>אנשים: <bdi dir="rtl">'+fmt(d.baseline?.people)+' ← '+fmt(t.people)+'</bdi> ('+(t.people-Number(d.baseline?.people||0)>=0?"+":"")+fmt(t.people-Number(d.baseline?.people||0))+').</li><li>ראשי בתי אב: <bdi dir="rtl">'+fmt(d.baseline?.heads)+' ← '+fmt(d.roleCounts?.HEAD)+'</bdi><br>בני ובנות זוג: <bdi dir="rtl">'+fmt(d.baseline?.spouses)+' ← '+fmt(d.roleCounts?.SPOUSE)+'</bdi><br>ילדים: <bdi dir="rtl">'+fmt(d.baseline?.children)+' ← '+fmt(d.roleCounts?.CHILD)+'</bdi>.</li><li>טלפונים שמולאו: <bdi dir="rtl">'+fmt(d.baseline?.phones)+' ← '+fmt(t.phoneFilled)+'</bdi>.</li><li>תאריכי לידה מלאים: <bdi dir="rtl">'+fmt(d.baseline?.birthComplete)+' ← '+fmt(t.birthComplete)+'</bdi><br>חלקיים: <bdi dir="rtl">'+fmt(d.baseline?.birthPartial)+' ← '+fmt(t.birthPartial)+'</bdi>.</li></ul><p class="report-note">ספירת "מילוי מלא" מחייבת שם פרטי, שם משפחה, טלפון, כינוי, מגדר ותאריך לידה מלא.</p>';
 const refreshedWrap=$("report-content").querySelector(".report-table-wrap");if(refreshedWrap){refreshedWrap.scrollLeft=savedScrollLeft;refreshedWrap.scrollTop=savedScrollTop;}
 $("report-updated").textContent="עודכן לאחרונה: "+new Date(d.generatedAt).toLocaleString("he-IL");
}
let reportTimer=null,reportBusy=false,reportLastChangeAt=null,reportLastRefreshAt=0;
let reportUserActiveUntil=0;
$("report-content").addEventListener("scroll",()=>{reportUserActiveUntil=Date.now()+12000},{passive:true});
async function refreshReport(force=false){if(reportBusy||!$("completion-report")?.open||Date.now()<reportUserActiveUntil||(!force&&Date.now()-reportLastRefreshAt<300000))return;reportBusy=true;try{const d=await api("/api/family/admin/completion-report");if(Date.now()>=reportUserActiveUntil){renderReport(d);reportLastChangeAt=d.lastChangeAt||null;reportLastRefreshAt=Date.now()}}catch(e){if(Date.now()>=reportUserActiveUntil)$("report-content").innerHTML='<p class="status">לא ניתן לטעון את הדו"ח: '+esc(e.message)+'</p>'}finally{reportBusy=false}}
async function checkReportChanges(){if(!$("completion-report")?.open||reportBusy)return;try{const s=await api("/api/family/admin/change-status");if(s.lastChangeAt&&s.lastChangeAt!==reportLastChangeAt&&Date.now()-reportLastRefreshAt>=300000)refreshReport()}catch(e){console.warn("Report change check failed",e)}}
function startReportRefresh(){if(reportTimer)clearInterval(reportTimer);refreshReport(true);reportTimer=setInterval(checkReportChanges,60000)}
$("completion-report").addEventListener("toggle",()=>{if($("completion-report").open)startReportRefresh();else if(reportTimer){clearInterval(reportTimer);reportTimer=null}});
function filterFamilies(){
 const query=String($("family-search").value||"").trim().toLocaleLowerCase("he");
 const normalize=value=>String(value??"").toLocaleLowerCase("he").replace(/[\\s\\-().+]/g,"");
 const needle=normalize(query);
 const cards=[...$("families").querySelectorAll(".family")];let visible=0;
 cards.forEach(card=>{const haystack=normalize(card.dataset.search||"");const match=!needle||haystack.includes(needle);card.hidden=!match;if(match)visible++});
 $("status").textContent=query?"מציג "+visible+" מתוך "+cards.length+" משפחות":"נמצאו "+cards.length+" משפחות";
}
$("family-search").addEventListener("input",filterFamilies);
async function load(){
 const d=await api("/api/family/admin/roster");
 $("families").innerHTML=d.families.length?d.families.map(familyCard).join(""):'<p class="muted">עדיין לא יובאו משפחות.</p>';
 filterFamilies();
 $("families").querySelectorAll(".family").forEach(card=>{
  const btn=card.querySelector(".save");
  card.querySelector(".delete-family").onclick=async()=>{const familyName=card.querySelector("summary span").textContent;if(!confirm("למחוק את המשפחה "+familyName+" מרשימת המשפחות הפעילות? כל הרשאות ההתחברות יבוטלו, והמשפחה לא תופיע עוד במערכת. יומן השינויים יישמר."))return;const del=card.querySelector(".delete-family"),status=card.querySelector(".status");del.disabled=true;status.textContent="מוחק את המשפחה...";try{await api("/api/family/admin/delete",{method:"POST",body:JSON.stringify({familyId:card.dataset.id})});await load();$("status").textContent="המשפחה נמחקה מרשימת המשפחות הפעילות. נתוני הביקורת נשמרו."}catch(e){status.textContent="מחיקת המשפחה נכשלה: "+e.message;del.disabled=false}};
  btn.onclick=async()=>{
   btn.disabled=true;const status=card.querySelector(".status");status.textContent="שומר...";
   const members=[...card.querySelectorAll(".person")].map(x=>({personId:x.dataset.personId,permissionId:x.dataset.permissionId||null,permissionVersion:x.dataset.version===""?null:Number(x.dataset.version),email:x.querySelector(".member-email").value.trim(),enabled:x.querySelector(".member-enabled").checked}));
   try{await api("/api/family/admin/access",{method:"POST",body:JSON.stringify({familyId:card.dataset.id,members})});await load();const updated=document.querySelector('.family[data-id="'+card.dataset.id+'"] .status');if(updated)updated.textContent="פרטי ההתחברות נשמרו"}
   catch(e){status.textContent=e.message;btn.disabled=false}
  };
 });
}
$("create-family-form").onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,button=form.querySelector('button[type="submit"]'),status=$("create-family-status"),fd=new FormData(form);button.disabled=true;status.textContent="יוצר משפחה...";try{const result=await api("/api/family/admin/create",{method:"POST",body:JSON.stringify({firstName:fd.get("firstName"),lastName:fd.get("lastName"),email:fd.get("email"),phoneNumber:fd.get("phoneNumber")})});form.reset();await load();const card=[...$("families").querySelectorAll(".family")].find(x=>x.dataset.id===result.familyId);if(card)card.open=true;status.textContent="המשפחה נוצרה. ראש בית האב מוגדר כמורשה התחברות וניהול."}catch(err){status.textContent=err.message}finally{button.disabled=false}};
async function init(){
 try{const s=await api("/api/family/auth/session");if(!s.authenticated||s.role!=="ADMIN"){$("denied").hidden=false;return}
  $("app").hidden=false;$("status").textContent="טוען...";
  await load();
 }catch{$("denied").hidden=false}
}
init();
