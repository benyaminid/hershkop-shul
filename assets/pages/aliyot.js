const $=id=>document.getElementById(id);
const api=(url,opt={})=>window.HershkopAPI.request(url,opt);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const hebrewNumeral=window.HershkopHebrewNumeral;
function markedHebrewNumeral(n){return n.length===1?n+"’":n.slice(0,-1)+"״"+n.slice(-1)}
function hebrewDateWords(s){const d=new Date(s+"T12:00:00Z"),parts=Object.fromEntries(new Intl.DateTimeFormat("en-US-u-ca-hebrew-nu-latn",{day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Jerusalem"}).formatToParts(d).map(x=>[x.type,x.value])),month=new Intl.DateTimeFormat("he-IL-u-ca-hebrew",{month:"long",timeZone:"Asia/Jerusalem"}).format(d),day=hebrewNumeral(parts.day),year=hebrewNumeral(Number(parts.year)-5000);return markedHebrewNumeral(day)+" "+month+" "+markedHebrewNumeral(year)}
function hebrewDateWithWeekday(s){const d=new Date(s+"T12:00:00Z"),weekday=new Intl.DateTimeFormat("he-IL",{weekday:"long",timeZone:"Asia/Jerusalem"}).format(d),dayName=weekday.startsWith("יום ")?weekday.slice(4):weekday;return dayName+" "+hebrewDateWords(s)}
function hebrewDate(s){return new Intl.DateTimeFormat("he-IL-u-ca-hebrew",{day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Jerusalem"}).format(new Date(s+"T12:00:00Z"))}
function currentSunday(){const d=new Date(),n=d.getDay();d.setDate(d.getDate()-n);return[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")}
function sundayForShabbat(s){const d=new Date(s+"T12:00:00Z");d.setUTCDate(d.getUTCDate()-6);return d.toISOString().slice(0,10)}
function reviewReasonLabel(code){const labels={ACTIVE_HEAD_MISSING:"לא נמצא ראש בית אב פעיל במשפחה",SUNSET_STATUS_UNKNOWN:"לא צוין אם התאריך חל לאחר השקיעה",BIRTH_DATE_INCOMPLETE:"תאריך הלידה חסר או חלקי",HEBREW_BIRTH_DATE_INCOMPLETE:"תאריך הלידה העברי חסר או חלקי",AMBIGUOUS_ADAR:"חודש אדר לא הוגדר באופן חד-משמעי",BIRTH_DATE_ORIGIN_UNKNOWN:"לא ידוע אם תאריך הלידה הוזן כתאריך עברי או הומר מתאריך לועזי",YAHRZEIT_DATE_INCOMPLETE:"תאריך הפטירה חסר או חלקי",HEBREW_YAHRZEIT_DATE_INCOMPLETE:"תאריך הפטירה העברי חסר או חלקי",YAHRZEIT_DATE_ORIGIN_UNKNOWN:"לא ידוע אם תאריך הפטירה הוזן כתאריך עברי או הומר מתאריך לועזי",GREGORIAN_ADAR_YAHRZEIT_NEEDS_HEBREW_REVIEW:"תאריך האזכרה חל באדר לפי התאריך הלועזי ודורש אימות של התאריך העברי",GREGORIAN_ADAR_BIRTHDAY_NEEDS_HEBREW_REVIEW:"יום ההולדת חל באדר לפי התאריך הלועזי ודורש אימות של התאריך העברי",BIRTH_HEBREW_YEAR_OUT_OF_RANGE:"שנת הלידה העברית מחוץ לטווח השנים שניתן לחשב",DEATH_HEBREW_YEAR_OUT_OF_RANGE:"שנת הפטירה העברית מחוץ לטווח השנים שניתן לחשב",BIOLOGICAL_LINK_NOT_CONFIRMED:"הקשר הביולוגי בין ההורה לילד עדיין לא אושר",AGE_OUT_OF_RANGE:"הגיל שחושב אינו בטווח תקין",AGE_UNAVAILABLE:"לא ניתן לחשב את הגיל לפי הנתונים הקיימים",SOURCE_DATE_NOT_COMPLETE:"תאריך המקור חסר או לא הושלם",YAHRZEIT_ADAR_RULE_PENDING:"כלל חישוב האזכרה בחודש אדר דורש בדיקה",ADAR_I_30_COMMUNITY_OVERRIDE_REQUIRED:"נדרש אימות של כלל הקהילה לתאריך ל׳ באדר א׳",TRIBAL_STATUS_UNKNOWN:"מעמד כהן, לוי או ישראל של ראש המשפחה אינו ידוע",CALCULATION_NEEDS_REVIEW:"נדרשת בדיקה ידנית של חישוב התאריך"};return labels[code]||"נדרשת בדיקה ידנית של פרטי האירוע"}
function statusName(x){return({COHEN:"כהן",LEVI:"לוי",ISRAEL:"ישראל",UNKNOWN:"לא ידוע",NOT_APPLICABLE:"לא רלוונטי"})[x]||x||"לא ידוע"}
function reasonText(reasons){return reasons.map(r=>r.eventType==="YAHRZEIT"?"פטירה של "+(r.subjectName||"קרוב משפחה"):"יומולדת ל"+(r.subjectName||"בן משפחה")).join(" וגם ")}
function confirmationLabel(status){return status==="YES"?"מעוניין בעלייה":status==="NO"?"לא מעוניין בעלייה":status==="PENDING"?"ממתין להודעת אימות":""}
let activeWeek="";

let activeRosterData=null;
function exportRosterToGabai(){
  if(!activeRosterData)return;
  const d=activeRosterData;
  const parsha=$("parsha").selectedOptions[0]?.textContent||"";
  const lines=["*עליות לתורה לשבת הקרובה*","פרשת "+parsha,"שבת: "+hebrewDateWithWeekday(d.eventWindowStart),"","*רשימת המועמדים לעלייה*"];
  const roster=d.roster||[];
  if(!roster.length)lines.push("אין מועמדים לעלייה לתורה.");
  roster.forEach((entry,index)=>{
    lines.push("",(index+1)+". *"+entry.personName+"*","משפחה: "+(entry.familyName||"לא ידוע"),"מעמד: "+statusName(entry.tribalStatus),"סטטוס אימות: "+(confirmationLabel(entry.confirmation?.status)||"טרם נשלחה בקשת אימות"),"חבר קהילה פעיל: "+(entry.isActiveCommunityMember?"כן":"לא"),"מנוי להתראות: "+(entry.hasNotificationSubscription?"כן":"לא"));
    (entry.reasons||[]).forEach(reason=>lines.push((reason.eventType==="YAHRZEIT"?"אזכרה":"יום הולדת")+" של "+(reason.subjectName||"בן משפחה")+" · "+hebrewDateWords(reason.eventDate)+(reason.hebrewDate?" ("+reason.hebrewDate+")":"")));
    if(entry.needsReview)lines.push("⚠️ נדרש בירור: מעמד כהן/לוי/ישראל אינו ידוע.");
  });
  const review=d.review||[];
  const unassigned=d.unassignedReview||[];
  if(review.length||unassigned.length){
    lines.push("","*אירועים הדורשים בדיקה לפני קביעת עלייה*");
    review.forEach((item,index)=>lines.push((index+1)+". "+(item.familyName||"משפחה לא ידועה")+" · "+(item.subjectName||"שם לא ידוע")+" · "+(item.eventType==="YAHRZEIT"?"אזכרה":"יום הולדת")+" · "+(item.eventDate?hebrewDateWords(item.eventDate):"תאריך לא ידוע")+" · "+reviewReasonLabel(item.reason)));
    unassigned.forEach((item,index)=>lines.push((review.length+index+1)+". "+(item.familyName||"משפחה לא ידועה")+" · "+(item.subjectName||"שם לא ידוע")+" · "+(item.eventType==="YAHRZEIT"?"אזכרה":"יום הולדת")+" · "+(item.sourceDate||"תאריך לא ידוע")+" · "+reviewReasonLabel(item.reason)));
  }
  lines.push("","הנתונים הופקו מרשימת העליות באתר הרשקופ שול.");
  const url="https://wa.me/972586796770?text="+encodeURIComponent(lines.filter(Boolean).join(" | "));
  window.open(url,"_blank","noopener");
}

const confirmationRequestsInFlight=new Set();
function getConfirmationStatus(row,personId){
  if(!row)return null;
  const statusId="send-status-"+personId;
  const all=[...document.querySelectorAll(".confirmation-status")];
  const matches=all.filter(node=>node.id===statusId||node.dataset.statusPerson===personId);
  let status=matches.shift()||null;
  matches.forEach(node=>node.remove());
  if(!status){status=document.createElement("span");status.className="confirmation-status";}
  status.id=statusId;
  status.dataset.statusPerson=personId;
  if(status.parentElement!==row)row.appendChild(status);
  return status;
}
async function refreshConfirmationStatuses(){
  if(!activeWeek||$("app").hidden)return;
  try{
    const d=await api("/api/family/aliyot?week="+encodeURIComponent(activeWeek));
    for(const entry of d.roster||[]){
      const tag=$("response-status-"+entry.personId);
      let send=$("send-status-"+entry.personId);
      const status=entry.confirmation?.status||"";
      if(tag){tag.textContent=confirmationLabel(status);tag.className="aliyah-response-tag "+(status==="YES"?"response-yes":status==="NO"?"response-no":status==="PENDING"?"response-pending":"");tag.hidden=!confirmationLabel(status);}
      if(status){
        const row=tag?.closest(".entry")?.querySelector(".confirmation-row");
        if(row)send=getConfirmationStatus(row,entry.personId);
      }
      if(send){
        if(status==="PENDING")send.textContent="נשלח · ממתין לתשובה";
        else if(status==="FAILED")send.textContent="אין הרשאות שליחה";
        else if(status==="YES")send.textContent="אושר";
        else if(status==="NO")send.textContent="סורב";
      }
    }
  }catch(e){/* Keep the last displayed status when a background refresh fails. */}
}
function sendStatusLabel(confirmation){if(!confirmation)return "";return confirmation.status==="FAILED"?"אין הרשאות שליחה":"נשלח"}
async function sendConfirmation(entry,button,week,parsha){
  if(confirmationRequestsInFlight.has(entry.personId))return;
  confirmationRequestsInFlight.add(entry.personId);
  button.dataset.sending="true";
  const row=button.closest(".confirmation-row");
  const status=getConfirmationStatus(row,entry.personId);
  button.disabled=true;
  status.textContent="שולח...";
  button.title="";
  try{
    const reason=reasonText(entry.reasons);
    const body="עליה לתורה לשבת פרשת "+parsha+".\nבשבת הקרובה נמצאת מועמד לעליה לתורה עבור "+reason+", נא לאשר הגעה בזמן.";
    const result=await api("/api/family/aliyah-confirmation",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({week,personId:entry.personId,parsha,reason,body})});
    status.textContent=result.sent?"נשלח":result.queued?"ממתין לשליחה":"אין הרשאות שליחה";
    button.title=result.sent?"ההתראה נשלחה בהצלחה":result.queued?"ההתראה תישלח לאחר שבת או חג":"לא נמצא מכשיר עם הרשאת התראות המשויך לאיש הקשר";
  }catch(e){
    status.textContent="שגיאה בשליחה";
    button.title=e.message||"לא ניתן לשלוח את ההתראה";
  }finally{
    confirmationRequestsInFlight.delete(entry.personId);
    button.disabled=false;
    button.dataset.sending="false";
  }
}
async function load(){
  const shabbat=$("parsha").value;if(!shabbat)return;
  const week=sundayForShabbat(shabbat);activeWeek=week;
  try{
    const d=await api("/api/family/aliyot?week="+encodeURIComponent(week));
    activeRosterData=d;
    $("export-whatsapp").disabled=false;
    $("window").innerHTML="טווח השבוע לצורך העלייה לתורה:<br><strong>מיום "+esc(hebrewDateWithWeekday(d.eventWindowStart))+" ועד יום "+esc(hebrewDateWithWeekday(d.eventWindowEnd))+"</strong>";
    const range=$("window").querySelector("strong");range.style.fontSize="1.1rem";while(range.scrollWidth>range.clientWidth&&parseFloat(getComputedStyle(range).fontSize)>11.5)range.style.fontSize=(parseFloat(getComputedStyle(range).fontSize)-.25)+"px";
    const parsha=$("parsha").selectedOptions[0]?.textContent||"";
    $("roster").innerHTML=d.roster.length?d.roster.map(x=>{
      const confirmation=confirmationLabel(x.confirmation?.status);
      const sendStatus=sendStatusLabel(x.confirmation);
      const responseTag='<span id="response-status-'+esc(x.personId)+'" class="aliyah-response-tag '+(x.confirmation?.status==="YES"?"response-yes":x.confirmation?.status==="NO"?"response-no":"")+'"'+(confirmation?"":" hidden")+'>'+esc(confirmation)+'</span>';
      return '<div class="entry"><div class="name">'+esc(x.personName)+' '+responseTag+'</div><div class="entry-status"><div class="entry-meta"><span class="tag">מעמד: '+esc(statusName(x.tribalStatus))+'</span></div><div class="entry-membership-meta">'+(x.isActiveCommunityMember?' <span class="community-active-tag">חבר קהילה פעיל</span>':'')+' <span class="notification-subscription-tag '+(x.hasNotificationSubscription?'notification-registered':'notification-not-registered')+'">'+(x.hasNotificationSubscription?'רשום להתראות':'לא רשום להתראות')+'</span></div></div><div class="reason">'+x.reasons.map(r=>esc(r.eventType==="YAHRZEIT"?"אזכרה":"יום הולדת")+" · "+esc(r.subjectName||"")+" · "+hebrewDateWords(r.eventDate)).join("<br>")+'</div><div class="confirmation-row"><button type="button" class="confirm-aliyah" data-person="'+esc(x.personId)+'">שליחת בקשת אימות</button>'+(sendStatus?'<span class="confirmation-status" data-status-person="'+esc(x.personId)+'" id="send-status-'+esc(x.personId)+'">'+esc(sendStatus)+'</span>':'')+'</div></div>';
    }).join(""):'<p class="muted">אין כרגע מועמדים לעלייה בשבוע זה.</p>';
    $("roster").querySelectorAll(".confirm-aliyah").forEach(button=>{
      const entry=d.roster.find(x=>x.personId===button.dataset.person);
      button.addEventListener("click",()=>sendConfirmation(entry,button,week,parsha));
    });

  }catch(e){$("status").textContent=e.message}
}
async function init(){
  try{
    const s=await api("/api/family/auth/session");
    if(!s.authenticated||s.role!=="ADMIN"){$("denied").hidden=false;return}
    $("app").hidden=false;
    const options=await api("/api/family/birthday-options");
    const items=options.parshiot||[];
    $("parsha").innerHTML=items.map(x=>'<option value="'+esc(x.date)+'">'+esc(x.label)+'</option>').join("");
    if(!items.length)throw Error("לא נמצאו פרשיות לבחירה");
    const today=currentSunday();
    const current=items.find(x=>sundayForShabbat(x.date)===today)||items.find(x=>x.date>=new Date().toISOString().slice(0,10))||items[0];
    $("parsha").value=current.date;await load();
  }catch(e){$("status").textContent=e.message;$("denied").hidden=false}
}
$("parsha").onchange=load;
$("export-whatsapp").addEventListener("click",exportRosterToGabai);
init();
setInterval(refreshConfirmationStatuses,5000);
