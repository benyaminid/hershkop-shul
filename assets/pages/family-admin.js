const $=id=>document.getElementById(id),esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const api=(url,opt={})=>window.HershkopAPI.request(url,opt);
function personName(p){return[p.firstName,p.lastName].filter(Boolean).join(" ")}
function tribalStatusLabel(v){return({COHEN:"כהן",LEVI:"לוי",ISRAEL:"ישראל",UNKNOWN:"לא ידוע",NOT_APPLICABLE:"לא רלוונטי"})[v]||"לא ידוע"}
const optionList=(items,value)=>items.map(([v,l])=>'<option value="'+esc(v)+'" '+(String(value??"")===v?"selected":"")+'>'+esc(l)+'</option>').join("");
function field(label,name,value,type="text",extra=""){return '<label class="edit-field">'+esc(label)+'<input data-field="'+esc(name)+'" type="'+type+'" value="'+esc(value??"")+'" '+extra+'></label>'}
function selectField(label,name,value,items){return '<label class="edit-field">'+esc(label)+'<select data-field="'+esc(name)+'">'+optionList(items,value)+'</select></label>'}
const genderOptions=[["M","זכר"],["F","נקבה"],["UNKNOWN","לא צוין"]];
const tribeOptions=[["COHEN","כהן"],["LEVI","לוי"],["ISRAEL","ישראל"],["UNKNOWN","לא ידוע"],["NOT_APPLICABLE","לא רלוונטי"]];
const monthOptions=[["","לא צוין"],["NISSAN","ניסן"],["IYYAR","אייר"],["SIVAN","סיוון"],["TAMUZ","תמוז"],["AV","אב"],["ELUL","אלול"],["TISHREI","תשרי"],["CHESHVAN","חשוון"],["KISLEV","כסלו"],["TEVET","טבת"],["SHEVAT","שבט"],["ADAR","אדר"],["ADAR_I","אדר א׳"],["ADAR_II","אדר ב׳"],["AMBIGUOUS_ADAR","אדר לא ידוע"]];
const sunsetOptions=[["UNKNOWN","לא ידוע"],["NO","לפני השקיעה"],["YES","אחרי השקיעה"]];
const dateOriginOptions=[["UNKNOWN","לא ידוע"],["FROM_GREGORIAN","מתאריך לועזי"],["EXPLICIT_HEBREW","הוזן כתאריך עברי"]];
const dateStatusOptions=[["COMPLETE","מלא"],["PARTIAL","חלקי"],["NEEDS_REVIEW","דורש בדיקה"]];
function familyCard(f){
 const head=f.people.find(p=>p.role==="HEAD"),displayName=[f.name,head?.firstName].filter(Boolean).join(" · ");
 const people=f.people.map(p=>{
  const perm=f.permissions.find(x=>x.personId===p.id),email=perm?.googleEmail||"",contactEmail=perm?.contactEmail||"",fixed=p.role==="HEAD"||p.role==="SPOUSE",enabled=fixed?!!perm?.googleEmail:!!(perm&&perm.approvalStatus==="APPROVED"&&Number(perm.active)===1&&Number(perm.canManageFamily)===1),birth=p.birth||{};
  const role=p.role==="HEAD"?"ראש בית אב":p.role==="SPOUSE"?(p.gender==="M"?"בן זוג":p.gender==="F"?"בת זוג":"בן/בת זוג"):"ילד/ה "+(p.childIndex||"");
  return '<section class="person" data-person-id="'+esc(p.id)+'" data-role="'+esc(p.role)+'" data-active="'+Number(p.active)+'" data-version="'+Number(p.version)+'" data-permission-id="'+esc(perm?.id||"")+'" data-permission-version="'+(perm?Number(perm.version):"")+'" data-birth-version="'+(birth.version==null?"":Number(birth.version))+'"><div class="person-title"><b>'+esc(role)+': '+esc(personName(p))+'</b></div><div class="edit-grid">'+field("כינוי","nickname",p.nickname,'text','maxlength="100"')+field("טלפון נייד","phone_number",p.phoneNumber,'tel','maxlength="30" inputmode="tel"')+selectField("מגדר","gender",p.gender,genderOptions)+(p.role==="HEAD"?selectField("מעמד","tribal_status",p.tribalStatus,tribeOptions):'<label class="edit-field">מעמד (לפי ראש המשפחה)<input type="text" value="'+esc(tribalStatusLabel(head?.tribalStatus||"UNKNOWN"))+'" readonly disabled></label>')+'</div><div class="person-birthday"><b>יום הולדת</b><div class="birthday-values">'+(birth.hebrewDay||birth.hebrewMonth||birth.hebrewYear?'<span>עברי: '+esc([birth.hebrewDay,({NISSAN:"ניסן",IYYAR:"אייר",SIVAN:"סיוון",TAMUZ:"תמוז",AV:"אב",ELUL:"אלול",TISHREI:"תשרי",CHESHVAN:"חשוון",KISLEV:"כסלו",TEVET:"טבת",SHEVAT:"שבט",ADAR:"אדר",ADAR_I:"אדר א׳",ADAR_II:"אדר ב׳",AMBIGUOUS_ADAR:"אדר לא ידוע"})[birth.hebrewMonth]||"",birth.hebrewYear].filter(Boolean).join(" "))+'</span>':'')+(birth.gregorianDate?'<span class="birthday-separator" aria-hidden="true">|</span><span>לועזי: <bdi>'+esc(birth.gregorianDate.split("-").reverse().join("/"))+'</bdi></span>':'')+(!birth.gregorianDate&&!birth.hebrewDay&&!birth.hebrewMonth&&!birth.hebrewYear?'<span class="muted">לא הוזן תאריך לידה</span>':'')+'</div></div>'+(p.role==="HEAD"||p.role==="SPOUSE"?'<div class="person-contact-email">'+field("אימייל ליצירת קשר","contact_email",contactEmail,"email",'maxlength="254" autocomplete="email" placeholder="name@example.com"')+'</div>':"")+'<label class="inline-check"><input data-field="is_active" type="checkbox" '+(Number(p.active)===1?"checked":"")+'> בן משפחה פעיל</label><div class="person-fields">'+field("חשבון Google להתחברות","access_email",email,"email",'maxlength="254" autocomplete="email" placeholder="name@example.com"')+'<label class="login-toggle"><input class="member-enabled" type="checkbox" '+(enabled?"checked":"")+' '+(fixed?"disabled":"")+'> התחברות וניהול הדף</label></div></section>';
 }).join("");
 const deceased=(f.deceasedParents||[]).map(d=>'<section class="related-record" data-deceased-id="'+esc(d.id)+'" data-version="'+Number(d.version)+'"><h4>'+ (d.role==="FATHER"?"אב שנפטר":"אם שנפטרה")+'</h4><div class="edit-grid">'+field("שם מלא","full_name",d.fullName,"text",'maxlength="160" required')+field("תאריך פטירה לועזי","death_gregorian_date",d.gregorianDate,"date")+field("יום עברי","death_hebrew_day_text",d.hebrewDay,"text",'maxlength="12"')+selectField("חודש עברי","death_hebrew_month",d.hebrewMonth,monthOptions)+field("שנה עברית","death_hebrew_year_text",d.hebrewYear,"text",'maxlength="12"')+selectField("אחרי השקיעה","death_after_sunset",d.afterSunset||"UNKNOWN",sunsetOptions)+selectField("מקור התאריך","death_date_origin",d.dateOrigin||"UNKNOWN",dateOriginOptions)+selectField("סטטוס תאריך","death_date_status",d.dateStatus||"NEEDS_REVIEW",dateStatusOptions)+'</div></section>').join("");
 const links=(f.links||[]).map(l=>'<div class="edit-grid related-record" data-link-id="'+esc(l.id)+'" data-version="'+Number(l.version)+'"><label class="edit-field">הנפטר<select data-field="deceased_parent_id">'+optionList((f.deceasedParents||[]).map(d=>[d.id,d.role==="FATHER"?"אב: "+d.fullName:"אם: "+d.fullName]),l.deceasedParentId)+'</select></label><label class="edit-field">בן משפחה<select data-field="person_id">'+optionList(f.people.map(p=>[p.id,personName(p)]),l.personId)+'</select></label>'+selectField("סוג קשר","relation_type",l.relationType,[["BIOLOGICAL","ביולוגי"],["GUARDIANSHIP","אפוטרופסות"],["OTHER","אחר"]])+'<label class="inline-check"><input data-field="is_active" type="checkbox" '+(Number(l.active)===1?"checked":"")+'> קשר פעיל</label></div>').join("");
 const mappings=(f.mappings||[]).map(m=>'<div class="related-record"><div class="record-meta">גיליון: '+esc(m.sourceSheet)+' · שורה: '+esc(m.sourceRow)+' · טווח: '+esc(m.sourceColumnRange)+' · תחום: '+esc(m.entityScope)+'</div><div class="edit-grid" data-mapping-id="'+esc(m.id)+'" data-version="'+Number(m.version)+'">'+selectField("אישור מיפוי","mapping_approval_status",m.approvalStatus,[["PENDING_REVIEW","ממתין לבדיקה"],["APPROVED","מאושר"],["REJECTED","נדחה"]])+selectField("מצב התאמה","match_status",m.matchStatus,[["CONFIRMED","מאומת"],["NEEDS_REVIEW","דורש בדיקה"],["REJECTED","נדחה"]])+'</div></div>').join("");
 const permissions=(f.permissions||[]).map(p=>'<div class="related-record" data-permission-record-id="'+esc(p.id)+'" data-version="'+Number(p.version)+'"><div class="edit-grid">'+field("אימייל ליצירת קשר","contact_email",p.contactEmail,"email",'maxlength="254"')+field("חשבון Google","google_account_email",p.googleEmail,"email",'maxlength="254"')+selectField("סטטוס אישור","approval_status",p.approvalStatus,[["PENDING_ADMIN","ממתין לאישור מנהל"],["APPROVED","מאושר"],["REVOKED","בוטל"]])+ '<label class="inline-check"><input data-field="can_manage_family" type="checkbox" '+(Number(p.canManageFamily)===1?"checked":"")+'> יכול לנהל את המשפחה</label><label class="inline-check"><input data-field="is_active" type="checkbox" '+(Number(p.active)===1?"checked":"")+'> הרשאת גישה פעילה</label></div></div>').join("");
 const matchStatusLabels={CONFIRMED:"מאומת",NEEDS_REVIEW:"דורש בדיקה",REJECTED:"נדחה"};
 const searchValues=[f.id,...f.people.flatMap(p=>[p.id,p.firstName,p.lastName,p.phoneNumber,p.nickname]),...f.permissions.flatMap(p=>[p.contactEmail,p.googleEmail]),...f.mappings.flatMap(m=>[m.sourceAnchor,m.sourceRow]),f.matchStatus,matchStatusLabels[f.matchStatus]||"",f.isActiveCommunityMember?"חבר קהילה פעיל":""].filter(Boolean).join(" ");
 return '<details class="family" data-id="'+esc(f.id)+'" data-version="'+Number(f.version)+'" data-search="'+esc(searchValues)+'"><summary><span class="family-summary-heading"><span>'+esc(displayName)+'</span>'+(f.isActiveCommunityMember?'<span class="community-active-tag">חבר קהילה פעיל</span>':'')+'</span></summary><div class="family-body"><section class="family-record"><h3>פרטי המשפחה</h3><div class="edit-grid">'+field("שם משפחה","family_name",f.name,"text",'maxlength="150" required')+selectField("מצב התאמה","family_match_status",f.matchStatus,[["CONFIRMED","מאומת"],["NEEDS_REVIEW","דורש בדיקה"],["REJECTED","נדחה"]])+'</div></section><h3>בני המשפחה ופרטים אישיים</h3>'+people+'<h3>הורים שנפטרו ופרטי אזכרה</h3>'+(deceased||'<p class="muted">לא נשמרו פרטי הורים שנפטרו.</p>')+'<h3>קשרים בין הורים לבני המשפחה</h3>'+(links||'<p class="muted">לא נשמרו קשרים.</p>')+'<h3>הרשאות גישה</h3>'+(permissions||'<p class="muted">לא קיימות רשומות הרשאה.</p>')+'<div class="family-actions"><button class="save-data">שמירת כל פרטי המשפחה</button><button type="button" class="save">שמירת פרטי התחברות מהירה</button><button type="button" class="delete-family">מחיקת משפחה</button></div><div class="status" role="status"></div></div></details>';
}

function renderDuplicateContacts(families){
 const types=[
  {key:"phone",label:"פלאפון",get:p=>p.phoneNumber,normalize:v=>String(v??"").replace(/\D/g,"")},
  {key:"email",label:"אימייל",get:(p,f)=>{const x=f.permissions.find(q=>q.personId===p.id);return [x?.contactEmail,x?.googleEmail].filter(Boolean)},normalize:v=>String(v??"").trim().toLocaleLowerCase("he")},
 ];
 const groups=[];
 types.forEach(type=>{
  const buckets=new Map();
  families.forEach(f=>{
   (f.people||[]).forEach(p=>{
    const raw=type.get(p,f),values=Array.isArray(raw)?raw:[raw];
    values.forEach(value=>{
     const normalized=type.normalize(value);if(!normalized)return;
     if(!buckets.has(normalized))buckets.set(normalized,{value:String(value).trim(),families:new Map()});
     const bucket=buckets.get(normalized);
     if(!bucket.families.has(f.id))bucket.families.set(f.id,{family:f,people:[]});
     const entry=bucket.families.get(f.id);
     if(!entry.people.some(x=>x.id===p.id))entry.people.push(p);
    });
   });
  });
  buckets.forEach(bucket=>{
   if(bucket.families.size<2)return;
   groups.push({type,value:bucket.value,matches:[...bucket.families.values()]});
  });
 });
 groups.sort((a,b)=>a.type.key.localeCompare(b.type.key)||a.value.localeCompare(b.value,"he"));
 const root=$("duplicate-contacts");
 if(!root)return;
 root.innerHTML=groups.length?groups.map(g=>'<section class="duplicate-group"><h4>'+esc(g.type.label)+': <bdi>'+esc(g.value)+'</bdi></h4>'+g.matches.map(m=>'<div class="duplicate-match"><b>'+esc(m.family.name||"משפחה ללא שם")+'</b><div>'+m.people.map(p=>esc(personName(p))).join(", ")+'</div></div>').join("")+'</section>').join(""):'<p class="muted">לא נמצאו נתונים כפולים בין משפחות שונות.</p>';
 $("duplicate-count").textContent=" ("+groups.length+")";
}
function renderRemovedFamilyMembers(people){
 const root=$("removed-family-members"),count=$("removed-family-members-count");
 if(!root||!count)return;
 count.textContent=" ("+people.length+")";
 if(!people.length){root.innerHTML='<p class="muted">אין כרגע אנשי קשר שהוסרו מהמשפחות.</p>';return}
 const roleLabel=p=>p.role==="HEAD"?"ראש בית אב":p.role==="SPOUSE"?"בן/בת זוג":"ילד/ה"+(p.childIndex?" "+p.childIndex:"");
 root.innerHTML=people.map(p=>'<section class="removed-family-person" data-id="'+esc(p.id)+'" data-family-id="'+esc(p.familyId)+'" data-version="'+Number(p.version)+'"><div class="removed-family-person-heading"><strong>'+esc([p.firstName,p.lastName].filter(Boolean).join(" ")||"איש קשר ללא שם")+'</strong><span>'+esc(p.familyName||"משפחה לא ידועה")+' · '+esc(roleLabel(p))+(Number(p.familyActive)===1?"":" · משפחה לא פעילה")+'</span></div><div class="removed-family-person-details">'+(p.nickname?'<span>כינוי: '+esc(p.nickname)+'</span>':"")+(p.phoneNumber?'<span>טלפון: <bdi>'+esc(p.phoneNumber)+'</bdi></span>':"")+'<span>מזהה: <bdi>'+esc(p.id)+'</bdi></span></div><div class="removed-family-person-actions"><button type="button" class="delete-removed-person" data-permanent-delete>מחיקה מוחלטת מהמאגר</button></div><div class="status" role="status"></div></section>').join("");
 root.querySelectorAll("[data-permanent-delete]").forEach(button=>button.addEventListener("click",()=>removeRemovedFamilyMember(button)));
}
async function removeRemovedFamilyMember(button){
 const card=button.closest("[data-id]"),id=card.dataset.id,familyId=card.dataset.familyId,version=Number(card.dataset.version);
 const name=card.querySelector("strong")?.textContent||"איש הקשר";
 if(!window.confirm("למחוק לצמיתות את "+name+"?\nהרשומה, תאריכי הלידה, הקשרים, ההרשאות, נתוני האירועים ופרטי הביקורת האישיים יימחקו מהמאגר. הפעולה בלתי הפיכה. השורה המקורית בגיליון Google וגיבויים חיצוניים אינם נמחקים בפעולה זו."))return;
 if(window.prompt("לאישור המחיקה הקלד בדיוק: מחיקה מוחלטת")!=="מחיקה מוחלטת")return;
 const status=card.querySelector(".status");
 button.disabled=true;status.textContent="מוחק את הרשומה לצמיתות...";
 try{
  const result=await api("/api/family/my-family/delete-member",{method:"POST",body:JSON.stringify({confirm:"DELETE_PERSON_PERMANENTLY",personId:id,personVersion:version,familyId})});
  if(!result.deleted||!result.verified)throw new Error("לא ניתן לאמת שהמחיקה הושלמה. רענן את הרשימה ובדוק את הרשומה.");
  await load();
 }catch(error){status.textContent=error.message||"לא ניתן למחוק את איש הקשר לצמיתות";button.disabled=false}
}
function renderReport(d){
 const t=d.totals||{},fmt=n=>Number(n||0).toLocaleString("he-IL");
 const roleNames={HEAD:"ראשי בתי אב",SPOUSE:"בני ובנות זוג",CHILD:"ילדים"};
 const rows=Array.isArray(d.roles)?d.roles:(Array.isArray(d.roles?.results)?d.roles.results:[]);
 const roleRows=rows.map(r=>{
  const code=String(r.roleCode??r.role??r["p.role"]??"").trim().toUpperCase();
  const label=roleNames[code]||"תפקיד לא מזוהה";
  const people=Number(r.people||0),fieldText=(filled,total)=>Number(filled||0)>=total&&total>0?"פרטים מלאים":fmt(filled)+" / "+fmt(total-Number(filled||0));
  return '<tr><th scope="row">'+label+'</th><td>'+fmt(people)+'</td><td>'+fieldText(r.firstFilled,people)+'</td><td>'+fieldText(r.lastFilled,people)+'</td><td>'+fieldText(r.phoneFilled,people)+'</td><td>'+fieldText(r.genderFilled,people)+'</td></tr>';
 }).join("");
 const reportWrap=$("report-content").querySelector(".report-table-wrap"),savedScrollLeft=reportWrap?reportWrap.scrollLeft:0,savedScrollTop=reportWrap?reportWrap.scrollTop:0;
 $("report-content").innerHTML='<div class="report-grid"><div class="report-stat"><span>חברי קהילה פעילים</span><b>'+fmt(t.people)+'</b></div><div class="report-stat"><span>חסרים פרטים כלשהם</span><b>'+fmt(t.peopleWithMissing)+'</b></div><div class="report-stat"><span>סה"כ שדות חסרים / חלקיים</span><b>'+fmt(t.missingFields)+'</b></div></div><h3>פירוט לפי תפקיד</h3><div class="report-table-wrap" role="region" aria-label="פירוט מילוי פרטים לפי תפקיד, ניתן לגלילה לרוחב" tabindex="0"><table class="report-table"><thead><tr><th>קבוצה</th><th>מספר חברים</th><th>שם פרטי מלא / חסר</th><th>שם משפחה מלא / חסר</th><th>טלפון מלא / חסר</th><th>מגדר מלא / חסר</th></tr></thead><tbody>'+roleRows+'</tbody></table></div><h3>סיכום שדות בכלל הקהילה</h3><ul><li>שם פרטי: '+fmt(t.firstFilled)+' מלאים, '+fmt(t.firstMissing)+' חסרים.</li><li>שם משפחה: '+fmt(t.lastFilled)+' מלאים, '+fmt(t.lastMissing)+' חסרים.</li><li>טלפון: '+fmt(t.phoneFilled)+' מלאים, '+fmt(t.phoneMissing)+' חסרים.</li><li>כינוי: '+fmt(t.nicknameFilled)+' מלאים, '+fmt(t.nicknameMissing)+' חסרים.</li><li>מגדר: '+fmt(t.genderFilled)+' מלאים, '+fmt(t.genderMissing)+' חסרים.</li></ul><h3>שינוי לעומת מדידת הבסיס</h3><ul><li>אנשים: <bdi dir="rtl">'+fmt(d.baseline?.people)+' ← '+fmt(t.people)+'</bdi> ('+(t.people-Number(d.baseline?.people||0)>=0?"+":"")+fmt(t.people-Number(d.baseline?.people||0))+').</li><li>ראשי בתי אב: <bdi dir="rtl">'+fmt(d.baseline?.heads)+' ← '+fmt(d.roleCounts?.HEAD)+'</bdi><br>בני ובנות זוג: <bdi dir="rtl">'+fmt(d.baseline?.spouses)+' ← '+fmt(d.roleCounts?.SPOUSE)+'</bdi><br>ילדים: <bdi dir="rtl">'+fmt(d.baseline?.children)+' ← '+fmt(d.roleCounts?.CHILD)+'</bdi>.</li><li>טלפונים שמולאו: <bdi dir="rtl">'+fmt(d.baseline?.phones)+' ← '+fmt(t.phoneFilled)+'</bdi>.</li></ul>';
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
$("rebuild-events-button").addEventListener("click",async()=>{const button=$("rebuild-events-button"),status=$("rebuild-events-status");if(!window.confirm("להפעיל חישוב מחדש של כל ימי ההולדת והאזכרות?"))return;button.disabled=true;status.textContent="מחשב מחדש את האירועים. התהליך עשוי להימשך זמן מה...";try{const result=await api("/api/family/admin/rebuild-events",{method:"POST",body:JSON.stringify({})});if(!result.ok)throw new Error(result.error||"החישוב לא הושלם");status.textContent="החישוב הושלם בהצלחה. נוצרו "+Number(result.occurrenceCount||0).toLocaleString("he-IL")+" מועדים ונרשמו "+Number(result.reviewCount||0).toLocaleString("he-IL")+" פריטים לבדיקה. אפשר לרענן את מסך ימי ההולדת.";button.textContent="החישוב הושלם";}catch(error){status.textContent=error.message||"החישוב נכשל. הנתונים הקודמים נשמרו.";button.disabled=false}});
function filterFamilies(){
 const query=String($("family-search").value||"").trim().toLocaleLowerCase("he");
 const normalize=value=>String(value??"").toLocaleLowerCase("he").replace(/[\s().+-]/g,"");
 const needle=normalize(query);
 const cards=[...$("families").querySelectorAll(".family")];let visible=0;
 cards.forEach(card=>{const haystack=normalize(card.dataset.search||"");const match=!needle||haystack.includes(needle);card.hidden=!match;if(match)visible++});
 $("status").textContent=query?"מציג "+visible+" מתוך "+cards.length+" משפחות":"נמצאו "+cards.length+" משפחות";
}
$("family-search").addEventListener("input",filterFamilies);
async function load(){
 const [d,removed]=await Promise.all([api("/api/family/admin/roster"),api("/api/family/admin/removed-members")]);
 $("families").innerHTML=d.families.length?d.families.map(familyCard).join(""):'<p class="muted">עדיין לא יובאו משפחות.</p>';
 renderDuplicateContacts(d.families||[]);
 renderRemovedFamilyMembers(removed.people||[]);
 filterFamilies();
 $("families").querySelectorAll(".family").forEach(card=>{
  card.querySelector(".delete-family").onclick=async()=>{const familyName=card.querySelector("summary span").textContent;if(!confirm("למחוק את המשפחה "+familyName+" מרשימת המשפחות הפעילות? כל הרשאות ההתחברות יבוטלו, והמשפחה לא תופיע עוד במערכת. יומן השינויים יישמר."))return;const del=card.querySelector(".delete-family"),status=card.querySelector(".status");del.disabled=true;status.textContent="מוחק את המשפחה...";try{await api("/api/family/admin/delete",{method:"POST",body:JSON.stringify({familyId:card.dataset.id})});await load();$("status").textContent="המשפחה נמחקה מרשימת המשפחות הפעילות. נתוני הביקורת נשמרו."}catch(e){status.textContent="מחיקת המשפחה נכשלה: "+e.message;del.disabled=false}};
  card.querySelector(".save-data").onclick=async()=>{
   const button=card.querySelector(".save-data"),status=card.querySelector(".status"),familyId=card.dataset.id,ops=[];
   const value=(root,name)=>root.querySelector('[data-field="'+name+'"]')?.value??"";
   const checked=(root,name)=>root.querySelector('[data-field="'+name+'"]')?.checked?1:0;
   button.disabled=true;status.textContent="שומר את כל פרטי המשפחה...";
   try{
    const familyRoot=card.querySelector(".family-record"),familyVersion=Number(card.dataset.version);
    ops.push({table:"families",action:"UPDATE",payload:{family_id:familyId,expected_version:familyVersion,family_name:value(familyRoot,"family_name").trim(),match_status:value(familyRoot,"family_match_status")}});
    card.querySelectorAll(".person").forEach(p=>{
     const id=p.dataset.personId,version=Number(p.dataset.version),payload={person_id:id,family_id:familyId,expected_version:version,first_name:value(p,"first_name").trim(),last_name:value(p,"last_name").trim(),nickname:value(p,"nickname").trim()||null,phone_number:value(p,"phone_number").trim()||null,gender:value(p,"gender"),...(p.dataset.role==="HEAD"?{tribal_status:value(p,"tribal_status")}:{}),is_active:checked(p,"is_active")};
     ops.push({table:"persons",action:"UPDATE",payload});
    });
    card.querySelectorAll("[data-deceased-id]").forEach(d=>{
     const id=d.dataset.deceasedId,version=Number(d.dataset.version);
     ops.push({table:"deceased_parents",action:"UPDATE",payload:{deceased_parent_id:id,family_id:familyId,expected_version:version,full_name:value(d,"full_name").trim(),death_gregorian_date:value(d,"death_gregorian_date")||null,death_hebrew_day:null,death_hebrew_day_text:value(d,"death_hebrew_day_text").trim()||null,death_hebrew_month:value(d,"death_hebrew_month")||null,death_hebrew_year:null,death_hebrew_year_text:value(d,"death_hebrew_year_text").trim()||null,date_origin:value(d,"death_date_origin"),death_after_sunset:value(d,"death_after_sunset"),date_status:value(d,"death_date_status")}});
    });
    card.querySelectorAll("[data-link-id]").forEach(l=>ops.push({table:"parent_child_links",action:"UPDATE",payload:{link_id:l.dataset.linkId,family_id:familyId,expected_version:Number(l.dataset.version),deceased_parent_id:value(l,"deceased_parent_id"),person_id:value(l,"person_id"),relation_type:value(l,"relation_type"),is_active:checked(l,"is_active")}}));
    card.querySelectorAll("[data-mapping-id]").forEach(m=>ops.push({table:"source_mappings",action:"UPDATE",payload:{mapping_id:m.dataset.mappingId,family_id:familyId,expected_version:Number(m.dataset.version),mapping_approval_status:value(m,"mapping_approval_status"),match_status:value(m,"match_status")}}));
    card.querySelectorAll("[data-permission-record-id]").forEach(p=>ops.push({table:"user_permissions",action:"UPDATE",payload:{permission_id:p.dataset.permissionRecordId,family_id:familyId,expected_version:Number(p.dataset.version),contact_email:value(p,"contact_email").trim().toLowerCase()||null,google_account_email:value(p,"google_account_email").trim().toLowerCase()||null,approval_status:value(p,"approval_status"),can_manage_family:checked(p,"can_manage_family"),is_active:checked(p,"is_active")}}));
    if(ops.length>100)throw new Error("יש יותר מדי שדות לשמירה בפעולה אחת. פצל את השמירה.");
    await api("/api/family/admin/update",{method:"POST",body:JSON.stringify({familyId,operations:ops})});
    await load();const updated=document.querySelector('.family[data-id="'+familyId+'"]');if(updated){updated.open=true;updated.querySelector(".status").textContent="כל פרטי המשפחה נשמרו בהצלחה ונרשמו ביומן השינויים."}
   }catch(e){status.textContent=e.message;button.disabled=false}
  };
  const btn=card.querySelector(".save");
  btn.onclick=async()=>{
   btn.disabled=true;const status=card.querySelector(".status");status.textContent="שומר פרטי התחברות...";
   const members=[...card.querySelectorAll(".person")].filter(x=>x.dataset.active==="1").map(x=>({personId:x.dataset.personId,permissionId:x.dataset.permissionId||null,permissionVersion:x.dataset.permissionVersion===""?null:Number(x.dataset.permissionVersion),email:x.querySelector('[data-field="access_email"]').value.trim(),contactEmail:x.querySelector('[data-field="contact_email"]')?.value.trim()||"",enabled:x.querySelector(".member-enabled").checked}));
   try{await api("/api/family/admin/access",{method:"POST",body:JSON.stringify({familyId:card.dataset.id,members})});await load();const updated=document.querySelector('.family[data-id="'+card.dataset.id+'"]');if(updated){updated.open=true;updated.querySelector(".status").textContent="פרטי ההתחברות נשמרו"}}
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
