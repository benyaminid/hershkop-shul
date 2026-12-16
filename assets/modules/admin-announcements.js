(function(){
"use strict";
function create({$,api,message,escapeHtml}){
 let banners=[],pushOptionsLoaded=false,lastPushPreview=null;
function localDate(){const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function bannerMessage(text,error=false){message($("bannerMsg"),text,error)}
function renderBanners(){
  const root=$("bannerList");
  banners.sort((a,b)=>Number(b.publishedAt||0)-Number(a.publishedAt||0)||String(b.date||"").localeCompare(String(a.date||"")));
  if(!banners.length){root.innerHTML='<div class="empty">אין מודעות כרגע.</div>';return}
  const expired=(b)=>{
    const hours=Math.max(1,Math.min(8760,Number(b.popupHours)||24));
    let published=Number(b.publishedAt);
    if(!Number.isFinite(published)||published<=0)published=new Date(String(b.date||"")+'T00:00:00').getTime();
    return Number.isFinite(published)&&Date.now()>published+hours*3600000;
  };
  const currentBanner=banners.find(b=>!expired(b));
  const renderOne=(b,i)=>'<div class="item" style="cursor:default;align-items:flex-start">'+
    (b.type==="image"?'<img class="thumb" src="'+escapeHtml(b.src||"")+'" alt="">':'<div class="thumb" style="display:grid;place-items:center">🎀</div>')+
    '<div class="itemmain"><small>'+(b.popup?"מוצג כ-Popup":"מופיע רק בעמוד מודעות ועדכונים")+'</small>'+
    '<div class="checks" style="margin:6px 0"><label><input type="checkbox" data-banner-popup="'+i+'" '+(b.popup?"checked":"")+'> הצג כ-Popup</label></div>'+
    '<label style="margin:6px 0 3px">מספר שעות להצגת Popup</label><input type="number" min="1" max="8760" step="1" value="'+Math.max(1,Math.min(8760,Number(b.popupHours)||24))+'" data-banner-hours="'+i+'" aria-label="מספר שעות להצגת Popup" style="max-width:130px"></div>'+
    '<button type="button" class="danger" data-banner-delete="'+i+'">מחיקה</button></div>';
  const current=currentBanner?renderOne(currentBanner,banners.indexOf(currentBanner)):"";
  const previous=banners.filter(b=>b!==currentBanner).map(b=>renderOne(b,banners.indexOf(b))).join("");
  root.innerHTML=current+(previous?'<details style="margin-top:14px"><summary style="cursor:pointer;font-weight:700;padding:12px 0">מודעות קודמות ('+banners.filter(b=>b!==currentBanner).length+')</summary><div style="padding-top:8px">'+previous+'</div></details>':"");
}
async function loadBanners(){
  try{const data=await api("/api/banners");banners=Array.isArray(data.banners)?data.banners:[];renderBanners();bannerMessage("")}
  catch(e){bannerMessage("טעינת המודעות נכשלה: "+e.message,true)}
}
async function saveBanners(){
  bannerMessage("שומר מודעות...");
  try{await api("/api/banners",{method:"PUT",body:JSON.stringify({banners})});bannerMessage("המודעות נשמרו בהצלחה.");renderBanners()}
  catch(e){bannerMessage("שמירת המודעות נכשלה: "+e.message,true);throw e}
}

function pushSelection(){
  const selected={};
  document.querySelectorAll("[data-push-audience]").forEach(el=>{selected[el.dataset.pushAudience]=el.checked});
  selected.familyIds=Array.from($("pushFamilies").selectedOptions).map(x=>x.value);
  selected.personIds=Array.from($("pushPeople").selectedOptions).map(x=>x.value);
  return selected;
}
function pushSelectionKey(){return JSON.stringify(pushSelection())}
function invalidatePushPreview(){lastPushPreview=null;message($("globalPushPreviewMsg"),"בחירת הקהל השתנתה. יש להציג שוב את רשימת הנמענים.");}
async function loadPushOptions(){
  if(pushOptionsLoaded)return;
  try{
    const data=await api("/api/admin/push-targets");
    $("pushFamilies").innerHTML=(data.families||[]).map(x=>'<option value="'+escapeHtml(x.id)+'">'+escapeHtml(x.name)+'</option>').join("");
    $("pushPeople").innerHTML=(data.people||[]).map(x=>'<option value="'+escapeHtml(x.id)+'">'+escapeHtml(x.lastName||x.familyName)+', '+escapeHtml(x.firstName||"")+(x.familyName&&x.familyName!==x.lastName?" · "+escapeHtml(x.familyName):"")+(x.gender==="M"?" · זכר":x.gender==="F"?" · נקבה":"")+'</option>').join("");
    pushOptionsLoaded=true;
  }catch(e){message($("globalPushPreviewMsg"),"טעינת קהלי היעד נכשלה: "+e.message,true)}
}
async function previewPush(){
  const button=$("globalPushPreview");
  button.disabled=true;message($("globalPushPreviewMsg"),"מחשב את רשימת הנמענים...");
  await loadPushOptions();
  const selection=pushSelection();
  try{
    const data=await api("/api/admin/push-targets",{method:"POST",body:JSON.stringify({selection})});
    lastPushPreview={key:pushSelectionKey(),data};
    const names=(data.names||[]).slice(0,15);
    const more=(data.names||[]).length>15?" ועוד":"";
    const detail=names.length?" נמענים: "+names.join(", ")+more+".":"";
    message($("globalPushPreviewMsg"),"נמצאו "+data.recipients+" נמענים ב-"+data.devices+" מכשירים פעילים."+detail);
  }catch(e){lastPushPreview=null;message($("globalPushPreviewMsg"),"לא ניתן להציג נמענים: "+e.message,true)}
  finally{button.disabled=false}
}
const pushDetails=$("pushAudience").closest("details");
if(pushDetails)pushDetails.addEventListener("toggle",()=>{if(pushDetails.open)loadPushOptions()});
document.querySelectorAll("[data-push-audience]").forEach(el=>el.addEventListener("change",invalidatePushPreview));
$("pushFamilies").addEventListener("change",invalidatePushPreview);
$("pushPeople").addEventListener("change",invalidatePushPreview);
$("globalPushPreview").addEventListener("click",previewPush);
$("globalPushSend").addEventListener("click",async()=>{
  const text=$("globalPushText").value.trim();
  if(!text){message($("globalPushMsg"),"יש לכתוב את תוכן ההתראה.",true);return}
  if(!lastPushPreview||lastPushPreview.key!==pushSelectionKey()){
    await previewPush();
    if(!lastPushPreview)return;
    message($("globalPushMsg"),"רשימת הנמענים הוצגה. בדוק אותה ולחץ שוב על שליחה כדי להמשיך.");
    return;
  }
  const count=lastPushPreview.data.recipients,devices=lastPushPreview.data.devices;
  if(!devices){message($("globalPushMsg"),"לא נמצאו מכשירים פעילים בקהל שנבחר.",true);return}
  if(!confirm("לשלוח את ההודעה ל-"+count+" נמענים ("+devices+" מכשירים)?"))return;
  const button=$("globalPushSend");button.disabled=true;message($("globalPushMsg"),"שולח התראה לקהל שנבחר...");
  try{
    const preview=lastPushPreview.data;
    const result=await api("/api/admin/push-broadcast",{method:"POST",body:JSON.stringify({body:text,selection:pushSelection()})});
    $("globalPushText").value="";lastPushPreview=null;
    message($("globalPushMsg"),"ההתראה התקבלה לשליחה ל-"+preview.recipients+" נמענים ב-"+preview.devices+" מכשירים."+(result.queued?" ההודעה ממתינה לסיום שבת או חג.":" אם השליחה נעשתה בשבת או בחג, היא תישלח בצאתם."));
  }catch(e){message($("globalPushMsg"),"שליחת ההתראה נכשלה: "+e.message,true)}
  finally{button.disabled=false}
});
$("bannerFiles").addEventListener("change",async()=>{
  const files=Array.from($("bannerFiles").files||[]);if(!files.length)return;
  if(files.some(f=>f.size>5*1024*1024)){bannerMessage("כל תמונה חייבת להיות עד 5MB.",true);$("bannerFiles").value="";return}
  const date=localDate(),popup=$("bannerPopup").checked;
  try{
    for(let i=0;i<files.length;i++){
      bannerMessage("מעלה תמונה "+(i+1)+" מתוך "+files.length+"...");
      const form=new FormData();form.append("file",files[i]);
      const response=await fetch("/api/admin/upload",{method:"POST",credentials:"same-origin",body:form});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||"העלאת התמונה נכשלה");
      banners.push({id:"banner-"+crypto.randomUUID(),type:"image",src:data.url,date,popup,popupHours:24,publishedAt:Date.now(),w:0,h:0,alt:alt||files[i].name.replace(/\.[^.]+$/,"")});
    }
    await saveBanners();
    $("bannerFiles").value="";
  }catch(e){bannerMessage(e.message,true)}
});
$("bannerList").addEventListener("change",async e=>{
  const popupInput=e.target.closest("input[data-banner-popup]");
  if(popupInput){const i=Number(popupInput.dataset.bannerPopup);if(!banners[i])return;banners[i].popup=popupInput.checked;try{await saveBanners()}catch{}return}
  const hoursInput=e.target.closest("input[data-banner-hours]");if(!hoursInput)return;
  const i=Number(hoursInput.dataset.bannerHours);if(!banners[i])return;
  const hours=Math.max(1,Math.min(8760,Math.floor(Number(hoursInput.value)||24)));
  banners[i].popupHours=hours;if(!Number.isFinite(Number(banners[i].publishedAt)))banners[i].publishedAt=Date.now();
  try{await saveBanners()}catch{}
});
$("bannerList").addEventListener("click",async e=>{
  const button=e.target.closest("button[data-banner-delete]");if(!button)return;
  const i=Number(button.dataset.bannerDelete);if(!banners[i])return;
  if(!confirm("למחוק את המודעה?"))return;
  const old=banners.splice(i,1)[0];renderBanners();try{await saveBanners()}catch{banners.splice(i,0,old);renderBanners()}
});
 return {loadBanners};
}
window.HershkopAdminAnnouncements={create};
})();
