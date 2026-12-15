(function(){
"use strict";
const $=id=>document.getElementById(id);
let products=[], editing=null, editorOpen=false, pending=new Map(), pendingNew=[];
let globalDiscount=0;
let banners=[];
let bulletinState=null;
let lotteryState=null;
let selectedBulletinFile=null;
let catalogueProducts=[];
let catalogueExcluded=[];
let rulesSite=null;
let activeAdminTab="products";
function setAdminTab(tab){
 activeAdminTab=tab;
 $("productsTab").hidden=tab!=="products";
 $("editor").hidden=tab!=="products"||!editorOpen;
 $("bannerTab").hidden=tab!=="banners";
 $("bulletinTab").hidden=tab!=="bulletin";
 $("lotteryTab").hidden=tab!=="lottery";
 $("rulesTab").hidden=tab!=="rules";
 $("managersTab").hidden=tab!=="managers";

 document.querySelectorAll("[data-admin-tab]").forEach(b=>b.classList.toggle("active",b.dataset.adminTab===tab));
 $("add").hidden=tab!=="products";
 $("saveAll").hidden=tab!=="products"||!(pending.size||pendingNew.length);
 $("saveAllBottom").hidden=tab!=="products"||!(pending.size||pendingNew.length);
}
document.querySelectorAll("[data-admin-tab]").forEach(b=>b.addEventListener("click",()=>{const tab=b.dataset.adminTab;setAdminTab(tab);if(tab==="bulletin")loadBulletin();if(tab==="lottery")loadLottery();if(tab==="rules")loadRules();if(tab==="managers")loadManagers()}));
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
function bulletinMessage(text,error=false){message($("bulletinMsg"),text,error)}
function renderBulletin(){
  const box=$("bulletinCurrent");
  if(!bulletinState||!Array.isArray(bulletinState.pages)||!bulletinState.pages.length){
    box.textContent="לא הועלה עדיין עלון דרך לשונית זו. העלון הקיים באתר נשאר ללא שינוי עד להעלאה מוצלחת.";
    return;
  }
  const date=bulletinState.updatedAt?new Date(bulletinState.updatedAt).toLocaleString("he-IL"):"";
  box.textContent="העלון הנוכחי: פרשת "+bulletinState.parsha+" · "+bulletinState.pages.length+" עמודים"+(date?" · עודכן: "+date:"")+(bulletinState.sourceName?" · קובץ: "+bulletinState.sourceName:"");
}
async function loadBulletin(){
  try{const data=await api("/api/bulletin");bulletinState=data.bulletin||null;renderBulletin()}
  catch(e){$("bulletinCurrent").textContent="לא ניתן לטעון את פרטי העלון: "+e.message}
}
function rulesMessage(text,error=false){message($("rulesMsg"),text,error)}
function splitRuleSections(site){
 const news=site&&site.pages&&site.pages.news||{},parts=String(news.b||"").split(/\n\s*\n/).filter(Boolean);
 const read=(part)=>{const lines=String(part||"").split("\n"),heading=(lines.shift()||"").trim().replace(/^\*|\*$/g,"").replace(/:$/,"").trim();return{heading,body:lines.join("\n").trim()}};
 const one=read(parts[0]||""),two=read(parts[1]||""),titles=Array.isArray(news.ruleTitles)?news.ruleTitles:[];
 const bodies=Array.isArray(news.ruleBodies)?news.ruleBodies:[];return {pageTitle:news.t||"",title1:titles[0]||one.heading||"נהלי חלוקת הרשקלים",body1:bodies[0]??one.body,title2:titles[1]||two.heading||"נהלי מכירת המתנות",body2:bodies[1]??two.body,title3:titles[2]||"נהלי אבות ובנים",body3:site.pages&&site.pages.fathers&&site.pages.fathers.b||""};
}
function fillRules(site){rulesSite=JSON.parse(JSON.stringify(site||{}));const v=splitRuleSections(rulesSite);
 $("rulesPageTitle").value=v.pageTitle;$("rulesTitle1").value=v.title1;$("rulesBody1").value=v.body1;$("rulesTitle2").value=v.title2;$("rulesBody2").value=v.body2;$("rulesTitle3").value=v.title3;$("rulesBody3").value=v.body3;
}
async function loadRules(){rulesMessage("טוען את הנהלים...");try{const data=await api("/api/site-content");let site=data.site;if(!site){const response=await fetch("/site.json",{cache:"no-store"});if(!response.ok)throw new Error("לא ניתן לטעון את נתוני האתר");site=await response.json()}fillRules(site);rulesMessage("הנהלים נטענו. אפשר לערוך ולשמור.")}catch(e){rulesMessage("טעינת הנהלים נכשלה: "+e.message,true)}}
async function saveRules(){
 if(["rulesPageTitle","rulesTitle1","rulesTitle2","rulesTitle3"].some(id=>!$(id).value.trim())){rulesMessage("יש למלא את כל הכותרות.",true);return}
 const next=JSON.parse(JSON.stringify(rulesSite||{}));next.pages=next.pages||{};next.pages.news=next.pages.news||{};next.pages.fathers=next.pages.fathers||{};
 const t1=$("rulesTitle1").value.trim(),t2=$("rulesTitle2").value.trim(),t3=$("rulesTitle3").value.trim();
 next.pages.news.t=$("rulesPageTitle").value.trim();next.pages.news.b="*"+t1+":*\n"+$("rulesBody1").value.trim()+"\n\n*"+t2+":*\n"+$("rulesBody2").value.trim();
 next.pages.news.ruleTitles=[t1,t2,t3];next.pages.news.ruleBodies=[$("rulesBody1").value,$("rulesBody2").value];next.pages.fathers.b=$("rulesBody3").value;
 const button=$("rulesSave");button.disabled=true;rulesMessage("שומר את הנהלים...");
 try{const result=await api("/api/site-content",{method:"PUT",body:JSON.stringify({site:next})});fillRules(result.site||next);rulesMessage("הנהלים נשמרו בהצלחה ומוצגים באתר.")}catch(e){rulesMessage("שמירת הנהלים נכשלה: "+e.message,true)}finally{button.disabled=false}
}
$("rulesSave").addEventListener("click",saveRules);$("rulesReload").addEventListener("click",loadRules);
function detectParsha(fileName){
  const base=String(fileName||"").replace(/\.pdf$/i,"").replace(/[_]+/g," ").replace(/\s+/g," ").trim();
  const after=base.match(/פרשת\s+(.+?)(?=\s+(?:עלון|שבועי|תשפ|20\d{2})|$)/u);
  let candidate=(after?after[1]:base.replace(/^(?:עלון(?:\s+שבועי)?|שבועי)\s*[-–—:]?\s*/u,"").replace(/^פרשת\s*/u,"")).trim();
  candidate=candidate.replace(/\s+(?:תשפ[א-ת״׳"]*|20\d{2}).*$/u,"").replace(/\s*[-–—]\s*(?:עלון|שבועי).*$/u,"").trim();
  const names=["וזאת הברכה","חיי שרה","לך לך","אחרי מות","בהר בחוקותי","מטות מסעי","כי תבוא","כי תשא","כי תצא","בהעלותך","נשא","וירא","תולדות","ויצא","וישלח","וישב","מקץ","ויגש","ויחי","שמות","וארא","בשלח","יתרו","משפטים","תרומה","תצוה","ויקהל","פקודי","ויקרא","צו","שמיני","תזריע","מצורע","קדושים","אמור","בהר","בחוקותי","במדבר","שלח","קרח","חוקת","בלק","פינחס","מטות","מסעי","דברים","ואתחנן","עקב","ראה","שופטים","נצבים","וילך","האזינו","בראשית","נח","בא"];
  const norm=s=>s.replace(/[-–—]/g," ").replace(/\s+/g," ").trim();
  const found=names.sort((a,b)=>b.length-a.length).find(name=>norm(candidate).startsWith(norm(name)));
  return found||candidate;
}
function canvasBlob(canvas,quality){return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("לא ניתן להמיר עמוד לתמונה")),"image/jpeg",quality))}
async function uploadBulletin(file){
  const MAX=50*1024*1024,IMAGE_MAX=5*1024*1024;
  if(file.size<=0||file.size>MAX)throw new Error("קובץ ה-PDF חייב להיות עד 50MB.");
  if(!/\.pdf$/i.test(file.name))throw new Error("יש לבחור קובץ PDF.");
  const signature=new Uint8Array(await file.slice(0,5).arrayBuffer());
  if(String.fromCharCode(...signature)!=="%PDF-")throw new Error("הקובץ שנבחר אינו PDF תקין.");
  const parsha=$("bulletinParsha").value.trim().replace(/^פרשת\s*/u,"");
  if(!parsha)throw new Error("לא זוהה שם פרשה. הזן את שם הפרשה בשדה לפני ההעלאה.");
  bulletinMessage("טוען את מנוע קריאת ה-PDF...");
  if(!window.pdfjsLib){
    await new Promise((resolve,reject)=>{
      const script=document.createElement("script");
      script.src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
      script.onload=resolve;script.onerror=()=>reject(new Error("לא ניתן לטעון את מנוע ה-PDF. בדוק חיבור לאינטרנט ונסה שוב."));
      document.head.appendChild(script);
    });
  }
  const pdfjs=window.pdfjsLib;
  if(!pdfjs)throw new Error("מנוע קריאת ה-PDF לא נטען.");
  pdfjs.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  const pdf=await pdfjs.getDocument({data:await file.arrayBuffer()}).promise;
  if(!pdf.numPages)throw new Error("קובץ ה-PDF אינו מכיל עמודים.");
  const urls=[];
  $("bulletinProgressWrap").hidden=false;
  $("bulletinProgress").max=pdf.numPages;
  $("bulletinProgress").value=0;
  for(let number=1;number<=pdf.numPages;number++){
    $("bulletinProgressText").textContent="ממיר ומעלה עמוד "+number+" מתוך "+pdf.numPages+"...";
    const page=await pdf.getPage(number);
    const initial=page.getViewport({scale:1});
    const scale=Math.min(2.35,1500/initial.width);
    const viewport=page.getViewport({scale});
    const canvas=document.createElement("canvas");
    canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
    await page.render({canvasContext:canvas.getContext("2d"),viewport}).promise;
    let blob=await canvasBlob(canvas,.84);
    if(blob.size>IMAGE_MAX)blob=await canvasBlob(canvas,.68);
    if(blob.size>IMAGE_MAX){
      const smaller=document.createElement("canvas");
      smaller.width=Math.round(canvas.width*.78);smaller.height=Math.round(canvas.height*.78);
      smaller.getContext("2d").drawImage(canvas,0,0,smaller.width,smaller.height);
      blob=await canvasBlob(smaller,.66);
      smaller.width=0;smaller.height=0;
    }
    canvas.width=0;canvas.height=0;
    if(blob.size>IMAGE_MAX)throw new Error("עמוד "+number+" גדול מדי להעלאה גם לאחר הקטנה.");
    const form=new FormData();form.append("file",blob,"bulletin-page-"+String(number).padStart(3,"0")+".jpg");
    const response=await fetch("/api/admin/upload",{method:"POST",credentials:"same-origin",body:form});
    const data=await response.json().catch(()=>({}));
    if(!response.ok){if(response.status===401)showLogin();throw new Error(data.error||("העלאת עמוד "+number+" נכשלה"))}
    urls.push(data.url);
    $("bulletinProgress").value=number;
  }
  bulletinMessage("כל העמודים הועלו. שומר את העלון החדש...");
  const saved=await api("/api/bulletin",{method:"PUT",body:JSON.stringify({parsha,pages:urls,sourceName:file.name})});
  bulletinState=saved.bulletin||{parsha,pages:urls,sourceName:file.name};
  renderBulletin();
  $("bulletinProgressText").textContent="הושלמו "+pdf.numPages+" עמודים.";
  bulletinMessage("העלון עודכן בהצלחה. "+pdf.numPages+" עמודים נשמרו.");
}

function parseLotteryInput(raw){
 const text=String(raw||"").trim();
 if(!text)throw new Error("יש להזין מספרים להגרלה.");
 const values=new Set();
 const parts=text.split(",");
 if(parts.some(part=>!part.trim()))throw new Error("יש לבדוק שאין פסיקים ריקים.");
 for(const part of parts){
  const token=part.trim();
  const range=token.match(/^(\d{1,4})\s*-\s*(\d{1,4})$/);
  if(range){
   const start=Number(range[1]),end=Number(range[2]);
   if(start>end)throw new Error("טווח מספרים חייב להיות בסדר עולה.");
   if(end-start>9999)throw new Error("טווח המספרים גדול מדי.");
   for(let n=start;n<=end;n++)values.add(n);
  }else if(/^\d{1,4}$/.test(token)){values.add(Number(token))}
  else throw new Error("פורמט לא תקין. השתמש במספרים, פסיקים וטווחים עם מקף בלבד.");
  if(values.size>10000)throw new Error("אפשר להזין עד 10,000 מספרים שונים.");
 }
 if(values.size<5)throw new Error("נדרשים לפחות חמישה מספרים שונים להגרלה.");
 return Array.from(values);
}
function lotteryMessage(text,error=false){message($("lotteryMsg"),text,error)}
function updateLotteryPreview(){
 try{const values=parseLotteryInput($("lotteryNumbers").value);$("lotteryPreview").textContent="נמצאו "+values.length.toLocaleString("he-IL")+" מספרים שונים להשתתפות."}
 catch(e){$("lotteryPreview").textContent=e.message}
}
function renderLottery(){
 const root=$("lotteryResults"),history=$("lotteryHistory");
 if(!lotteryState||!Array.isArray(lotteryState.nums)||!lotteryState.nums.length){root.innerHTML='<p class="muted">עדיין לא בוצעה הגרלה דרך המערכת החדשה.</p>';history.innerHTML="";return}
 root.innerHTML='<h2>תוצאות ההגרלה האחרונה</h2><p class="muted">'+escapeHtml(lotteryState.wk||"")+'</p><div class="wn">'+lotteryState.nums.map(n=>'<span style="display:inline-grid;place-items:center;border-radius:50%;width:54px;height:54px;background:linear-gradient(#f5d77a,#c9971c);color:#3a2a00;font-weight:800;font-size:1.2rem">'+escapeHtml(n)+'</span>').join("")+'</div><p class="muted">תאריך: '+escapeHtml(lotteryState.date||"")+' · מספר משתתפים: '+escapeHtml(lotteryState.poolSize||"")+'</p>';
 const past=Array.isArray(lotteryState.history)?lotteryState.history:[];
 history.innerHTML=past.length?'<h2 style="margin-top:22px">היסטוריית הגרלות</h2>'+past.slice(0,10).map(h=>'<div class="item" style="cursor:default"><div class="itemmain"><strong>'+escapeHtml(h.parsha||h.wk||"הגרלה")+'</strong><small>'+escapeHtml(h.date||"")+' · '+(h.nums||[]).map(escapeHtml).join(", ")+'</small></div></div>').join(""):"";
}
function parshaFromTitle(title){
 const value=String(title||"").trim();
 const match=value.match(/פרשת\s+(.+?)(?:\s*[–—-]\s*|$)/u);
 return (match?match[1]:value.replace(/^עלון שבועי\s*[–—-]?\s*/u,"").replace(/^פרשת\s*/u,"")).trim();
}
async function defaultLotteryParsha(){
 if(bulletinState&&bulletinState.parsha)return String(bulletinState.parsha).trim();
 try{
  const response=await fetch("/site.json",{cache:"no-store"});
  if(response.ok){const site=await response.json();const title=site&&site.pages&&site.pages.bulletin&&site.pages.bulletin.t;const found=parshaFromTitle(title);if(found)return found}
 }catch{}
 return lotteryState&&lotteryState.parsha?String(lotteryState.parsha):parshaFromTitle(lotteryState&&lotteryState.wk);
}
async function loadLottery(){
 try{
  const data=await api("/api/lottery");lotteryState=data.lottery||null;
  $("lotteryParsha").value=await defaultLotteryParsha();
  $("lotteryNumbers").value=lotteryState&&lotteryState.input||"";
  $("lotteryParshaSource").textContent=$("lotteryParsha").value?"ברירת המחדל נלקחה מהעלון השבועי. אפשר לשנות לפני ההגרלה.":"לא נמצא שם פרשה בעלון. יש להזין אותו ידנית.";
  renderLottery();updateLotteryPreview();
 }catch(e){lotteryMessage("טעינת נתוני ההגרלה נכשלה: "+e.message,true)}
}
$("lotteryNumbers").addEventListener("input",updateLotteryPreview);
$("lotteryDraw").addEventListener("click",async()=>{
 let values;
 try{values=parseLotteryInput($("lotteryNumbers").value)}catch(e){lotteryMessage(e.message,true);return}
 const parsha=$("lotteryParsha").value.trim().replace(/^פרשת\s*/u,"");
 if(!parsha){lotteryMessage("יש להזין את שם הפרשה.",true);return}
 if(!confirm("להגריל חמישה מספרים מתוך "+values.length+" מספרים? התוצאות יחליפו את רשימת הזוכים הפעילה באתר."))return;
 const button=$("lotteryDraw");button.disabled=true;lotteryMessage("מנוע ההגרלה מבצע בחירה אקראית...");
 try{
  const data=await api("/api/lottery",{method:"POST",body:JSON.stringify({input:$("lotteryNumbers").value,parsha})});
  lotteryState=data.lottery;renderLottery();lotteryMessage("ההגרלה הושלמה ונשמרה. חמשת המספרים פורסמו באתר.");
 }catch(e){lotteryMessage("ההגרלה לא נשמרה: "+e.message,true)}
 finally{button.disabled=false}
});
async function saveBanners(){
  bannerMessage("שומר מודעות...");
  try{await api("/api/banners",{method:"PUT",body:JSON.stringify({banners})});bannerMessage("המודעות נשמרו בהצלחה.");renderBanners()}
  catch(e){bannerMessage("שמירת המודעות נכשלה: "+e.message,true);throw e}
}

$("globalPushSend").addEventListener("click",async()=>{
  const text=$("globalPushText").value.trim();
  if(!text){message($("globalPushMsg"),"יש לכתוב את תוכן ההתראה.",true);return}
  if(!confirm("לשלוח את ההודעה לכל חברי הקהילה שהפעילו התראות?"))return;
  const button=$("globalPushSend");button.disabled=true;message($("globalPushMsg"),"שולח התראה לכל המנויים...");
  try{
    await api("/api/admin/push-broadcast",{method:"POST",body:JSON.stringify({body:text})});
    $("globalPushText").value="";message($("globalPushMsg"),"ההתראה התקבלה לשליחה לכל המנויים שהפעילו התראות. אם השליחה נעשתה בשבת או בחג, היא תישלח בצאתם.");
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
$("bulletinFile").addEventListener("change",()=>{
  const file=$("bulletinFile").files&&$("bulletinFile").files[0];if(!file)return;
  selectedBulletinFile=file;
  $("bulletinParsha").value=detectParsha(file.name);
  $("bulletinProgressWrap").hidden=true;
  $("bulletinStart").hidden=false;
  $("bulletinStart").disabled=false;
  bulletinMessage("נבחר הקובץ: "+file.name+". בדוק את שם הפרשה ולחץ על 'המרה והעלאה'.");
});
$("bulletinStart").addEventListener("click",async()=>{
  if(!selectedBulletinFile)return;
  const file=selectedBulletinFile;
  $("bulletinFile").disabled=true;$("bulletinStart").disabled=true;
  try{
    await uploadBulletin(file);
    selectedBulletinFile=null;
    $("bulletinStart").hidden=true;
    $("bulletinFile").value="";
  }catch(error){bulletinMessage(error.message||"עדכון העלון נכשל.",true)}
  finally{$("bulletinFile").disabled=false;$("bulletinStart").disabled=false;}
});

function catalogueVisible(p){
  return !p.h&&(p.s==null||Number(p.s)>0||p.z===true);
}
function catalogueMessage(text,error=false){message($("catalogueMsg"),text,error)}
function catalogueImages(p){
  const urls=Array.isArray(p.imgs)&&p.imgs.length?p.imgs:(p.img?[p.img]:[]);
  return urls.slice(0,2);
}
function catalogueProductCard(p,index,printMode=false){
  const urls=catalogueImages(p);
  const src=u=>printMode?escapeHtml(new URL(u,location.origin).href):escapeHtml(u);
  let media;
  if(urls.length===2){
    media='<div class="catalogue-fan"><img src="'+src(urls[0])+'" alt="" onerror="this.style.display=\'none\'"><img src="'+src(urls[1])+'" alt="" onerror="this.style.display=\'none\'"></div>';
  }else if(urls.length===1){
    media='<img class="single-product-image" src="'+src(urls[0])+'" alt="" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'grid\'"><div class="emoji" style="display:none">'+escapeHtml(p.e||"🎁")+'</div>';
  }else{
    media='<div class="emoji">'+escapeHtml(p.e||"🎁")+'</div>';
  }
  return '<article class="product">'+media+'<div class="name">'+escapeHtml(p.n||"מוצר")+'</div><div class="price">'+escapeHtml(Number(p.p||0).toLocaleString("he-IL"))+' הרשקלים</div></article>';
}
function catalogueSettings(){
  const columns=Math.max(1,Math.min(6,Math.floor(Number($("catalogueColumns").value)||3)));
  const rows=Math.max(1,Math.min(8,Math.floor(Number($("catalogueRows").value)||4)));
  $("catalogueColumns").value=columns;$("catalogueRows").value=rows;
  return {columns,rows,perPage:columns*rows};
}
function renderCatalogue(){
  const root=$("cataloguePreview");
  const selected=catalogueProducts.filter(p=>!catalogueExcluded.includes(p));
  const removed=catalogueProducts.filter(p=>catalogueExcluded.includes(p));
  if(!catalogueProducts.length){root.className="empty";root.textContent="אין כרגע מוצרים פעילים להצגה בקטלוג.";return}
  root.className="";
  root.innerHTML='<strong>בקטלוג: '+selected.length+' מוצרים. הוסרו מהקטלוג: '+removed.length+'.</strong>'+
    '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px;margin-top:12px">'+
    selected.map((p)=>'<div style="display:flex;align-items:center;gap:8px;min-width:0;padding:8px;border:1px solid var(--line);border-radius:10px">'+
      '<div style="min-width:0;flex:1"><strong style="display:block;overflow-wrap:anywhere">'+escapeHtml(p.n)+'</strong><small>'+escapeHtml(p.p)+' הרשקלים</small></div>'+
      '<button type="button" class="secondary" data-catalogue-remove="'+catalogueProducts.indexOf(p)+'">הסר</button></div>').join("")+'</div>'+
    (removed.length?'<h3 style="margin-top:16px">מוצרים שהוסרו</h3><div style="display:flex;flex-wrap:wrap;gap:7px">'+removed.map(p=>'<button type="button" class="secondary" data-catalogue-restore="'+catalogueProducts.indexOf(p)+'">החזר: '+escapeHtml(p.n)+'</button>').join("")+'</div>':'');
  $("cataloguePrint").disabled=!selected.length;
}
async function loadCatalogue(){
  catalogueMessage("טוען את המוצרים כפי שהם מוצגים בחנות...");
  $("catalogueRefresh").disabled=true;$("cataloguePrint").disabled=true;
  try{
    const response=await fetch("/api/products",{credentials:"same-origin",cache:"no-store"});
    if(!response.ok)throw new Error("טעינת נתוני החנות נכשלה ("+response.status+").");
    const data=await response.json();
    if(!Array.isArray(data))throw new Error("התקבל מבנה נתונים לא תקין מהחנות.");
    catalogueProducts=data.filter(catalogueVisible).sort((x,y)=>(Number(x.p)||0)-(Number(y.p)||0)||String(x.n||"").localeCompare(String(y.n||""),"he"));
    catalogueExcluded=[];
    renderCatalogue();
    catalogueMessage("הקטלוג עודכן. "+catalogueProducts.length+" מוצרים פעילים נטענו. אפשר להסיר ולהחזיר מוצרים לפני ההדפסה.");
    $("cataloguePrint").disabled=!catalogueProducts.length;
  }catch(error){catalogueMessage(error.message||"לא ניתן לטעון את המוצרים.",true)}
  finally{$("catalogueRefresh").disabled=false}
}
$("cataloguePreview").addEventListener("click",e=>{
  const remove=e.target.closest("[data-catalogue-remove]");
  const restore=e.target.closest("[data-catalogue-restore]");
  if(remove){const p=catalogueProducts[Number(remove.dataset.catalogueRemove)];if(p&&!catalogueExcluded.includes(p))catalogueExcluded.push(p);renderCatalogue()}
  if(restore){const p=catalogueProducts[Number(restore.dataset.catalogueRestore)];catalogueExcluded=catalogueExcluded.filter(x=>x!==p);renderCatalogue()}
});
async function printCatalogue(){
  const selected=catalogueProducts.filter(p=>!catalogueExcluded.includes(p));
  if(!selected.length){catalogueMessage("אין מוצרים לייצוא. החזר לפחות מוצר אחד לקטלוג.",true);return}
  const {columns,rows,perPage}=catalogueSettings();
  const contentPageCount=Math.ceil(selected.length/perPage);
  const pageCount=contentPageCount+2;
  const pages=[];
  const w=window.open("","_blank");
  if(!w){catalogueMessage("הדפדפן חסם חלון חדש. אפשר לאפשר חלונות קופצים לאתר ולנסות שוב.",true);return}
  w.document.write('<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><title>טוען קטלוג...</title><body style="font-family:Arial;padding:30px;text-align:center">טוען את הנהלים ומכין את הקטלוג להדפסה...</body></html>');
  let rulesSite=null;
  try{const response=await fetch("/api/site-content",{credentials:"same-origin",cache:"no-store"});if(response.ok){const data=await response.json();rulesSite=data&&data.site||null}}catch(error){}
  if(!rulesSite){try{const response=await fetch("site.json",{cache:"no-store"});if(response.ok)rulesSite=await response.json()}catch(error){}}
  if(!rulesSite||!rulesSite.pages){w.close();catalogueMessage("לא ניתן לטעון את הנהלים. הקטלוג לא נוצר כדי שלא יחסר תוכן.",true);return}
  pages.push('<section class="page cover" dir="rtl"><div class="cover-brand" style="--cover-bg:url(\'img/'+String(rulesSite.home&&rulesSite.home.hero||"")+'.jpg\')"><img src="img/'+String(rulesSite.home&&rulesSite.home.hero||"")+'.jpg" alt="סמל הרשקופ שול"></div><div class="cover-title">קטלוג הפרסים</div><div class="cover-notes"><img class="cover-note note-one" src="img/3f8a82a5a40e4e81669c4459d17b0a45.jpg" alt="שטר הרשקופ"><img class="cover-note note-two" src="img/315b3bfa98758add21befb6ac9e7f736.jpg" alt="שטר הרשקופ"><img class="cover-note note-three" src="img/353c8c991d36649373f2fdfb155c46ec.jpg" alt="שטר הרשקופ"><img class="cover-note note-four" src="img/1341a13aaf4ce8a81c46bea8acd793cd.jpg" alt="שטר הרשקופ"></div><div class="cover-footer">הרשקופ שול · בית כנסת · קהילה · משפחה</div></section>');
  for(let i=0;i<contentPageCount;i++){
    const items=selected.slice(i*perPage,(i+1)*perPage);
    const cards=items.map((p,j)=>catalogueProductCard(p,j,true)).join("");
    const cellHeight=(255-(rows-1)*2.5)/rows;
    const imageHeight=Math.max(1,Math.min(48,cellHeight-17.4,420/perPage,125/columns*.72));
    pages.push('<section class="page" dir="rtl" style="--rows:'+rows+';--columns:'+columns+';--cell-height:'+cellHeight.toFixed(1)+'mm;--cell-width:'+(192/columns).toFixed(2)+'mm;--image-height:'+imageHeight.toFixed(1)+'mm"><header class="page-head"><div class="brand">הרש-שופ</div><div class="heading">קטלוג הפרסים</div></header><div class="products" style="grid-template-columns:repeat('+columns+',minmax(0,1fr));grid-template-rows:repeat('+rows+',minmax(0,1fr))">'+cards+'</div><footer>הרשקופ שול · '+(i+2)+'</footer></section>');
  }
  const ruleValues=splitRuleSections(rulesSite);
  const ruleSections=[
    {title:ruleValues.title1,body:ruleValues.body1},
    {title:ruleValues.title2,body:ruleValues.body2},
    {title:ruleValues.title3,body:ruleValues.body3}
  ];
  const renderRuleSection=(title,body,extraBody)=>{
    const paragraphs=String(body||"").split("\n").filter(line=>line.trim()).map(line=>{const value=line.trim(),isList=/^(?:\d+[.)]|[א-ת][.)])\s*/u.test(value);return '<p'+(isList?' class="rule-list-line"':'')+'>'+escapeHtml(value).replace(/\*([^*\n]+)\*/g,"<strong>$1</strong>")+'</p>'}).join("");
    const extraParagraphs=String(extraBody||"").split("\n").filter(line=>line.trim()).map(line=>{const value=line.trim(),isList=/^(?:\d+[.)]|[א-ת][.)])\s*/u.test(value);return '<p'+(isList?' class="rule-list-line"':'')+'>'+escapeHtml(value).replace(/\*([^*\n]+)\*/g,"<strong>$1</strong>")+'</p>'}).join("");
    const extraMarkup=extraBody!==undefined?'<p class="rule-extra-heading"><strong>תנאים נוספים</strong></p>'+extraParagraphs:"";
    return '<section class="catalogue-rule-section"><h2>'+escapeHtml(title)+'</h2><div class="catalogue-rule-copy">'+paragraphs+extraMarkup+'</div></section>';
  };
  const extraConditionsMatch=String(ruleSections[2].body||"").match(/(?:^|\n)\s*\*?תנאים נוספים:?\*?\s*\n/i);
  let fathersBody=ruleSections[2].body||"",extraConditionsBody=null;
  if(extraConditionsMatch){
    const splitAt=extraConditionsMatch.index+(extraConditionsMatch[0].startsWith("\n")?1:0);
    fathersBody=fathersBody.slice(0,splitAt).trim();
    extraConditionsBody=String(ruleSections[2].body||"").slice(extraConditionsMatch.index+extraConditionsMatch[0].length).trim();
  }
  const firstPageMarkup=renderRuleSection(ruleSections[0].title,ruleSections[0].body)+renderRuleSection(ruleSections[1].title,ruleSections[1].body)+renderRuleSection(ruleSections[2].title,fathersBody,extraConditionsBody===null?undefined:extraConditionsBody);
  pages.push('<section class="page rules-page" dir="rtl"><header class="page-head"><div class="brand">הרשקופ שול</div><div class="heading">נהלי חלוקה, מכירה ואבות ובנים</div></header><div class="catalogue-rules">'+firstPageMarkup+'</div><footer>הרשקופ שול · '+(contentPageCount+2)+'</footer></section>');
    const documentPages=pages.join("");
  w.document.open();
  w.document.write('<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="'+location.origin+'/"><title>קטלוג הרש-שופ להדפסה</title><link href="https://fonts.googleapis.com/css2?family=Heebo:wght@400;500;600;700;800&display=swap" rel="stylesheet"><style>*{box-sizing:border-box}html,body{margin:0;padding:0;font-family:Heebo,Arial,sans-serif;color:#eef0f5}.page{-webkit-print-color-adjust:exact;print-color-adjust:exact;width:210mm;height:297mm;padding:10mm 12mm 8mm;display:flex;flex-direction:column;direction:rtl;position:relative;isolation:isolate;overflow:hidden;background:radial-gradient(ellipse at 8% 12%,rgba(49,78,133,.42),transparent 38%),radial-gradient(ellipse at 94% 88%,rgba(177,127,39,.18),transparent 34%),linear-gradient(145deg,#0b1020 0%,#111a2d 54%,#0b1222 100%)}.page:before,.page:after{content:"";position:absolute;z-index:-1;pointer-events:none;border-radius:50%}.page:before{width:78mm;height:78mm;top:-43mm;left:-25mm;border:1px solid rgba(224,178,88,.26);box-shadow:0 0 0 5mm rgba(224,178,88,.035),0 0 0 11mm rgba(143,176,236,.035)}.page:after{width:52mm;height:52mm;bottom:-30mm;right:-19mm;border:1px solid rgba(143,176,236,.2);box-shadow:0 0 0 6mm rgba(143,176,236,.035),0 0 0 12mm rgba(224,178,88,.025)}.page-head{height:22mm;flex:none;border-bottom:1px solid rgba(224,178,88,.32);display:flex;align-items:center;justify-content:space-between;margin-bottom:4mm;position:relative}.page-head:after{content:"✦  ·  ✧  ·  ✦";position:absolute;bottom:-2.5mm;left:4mm;color:rgba(224,178,88,.65);font-size:8pt;letter-spacing:2px}.brand{font-size:17pt;font-weight:800;color:#e0b258;text-shadow:0 2px 14px rgba(224,178,88,.18)}.heading{font-size:11pt;font-weight:700;color:#a9c3f0}.products{flex:1;min-height:0;display:grid;gap:1.5mm}.product{min-width:0;min-height:0;border:0;border-radius:0;background:linear-gradient(145deg,rgba(255,255,255,.045),rgba(255,255,255,.012));padding:1mm;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;overflow:hidden;break-inside:avoid;position:relative}.product:before{content:"✧";position:absolute;top:1mm;inset-inline-end:2mm;color:rgba(224,178,88,.48);font-size:9pt}.product img,.emoji{width:100%;height:var(--image-height);max-height:var(--image-height);min-height:0;object-fit:contain;flex:none;border:0;outline:0;box-shadow:none;background:transparent;mix-blend-mode:normal}.product .catalogue-fan{height:var(--image-height);max-height:var(--image-height);width:100%;max-width:100%;display:block;position:relative;flex:none;overflow:hidden;isolation:isolate}.catalogue-fan img{position:absolute;top:0;width:54%;max-width:54%;height:100%;object-fit:contain;display:block}.catalogue-fan img:first-child{left:7%;transform:rotate(-7deg);z-index:3}.catalogue-fan img:last-child{right:7%;transform:rotate(7deg);z-index:2}.single-product-image{display:block}.emoji{display:grid;place-items:center;font-size:27pt}.name{font-size:clamp(11pt,min(calc(var(--cell-height)*.075),calc(var(--cell-width)*.12)),16pt);font-weight:700;color:#f1f3f8;line-height:1.2;margin-top:1mm;max-height:2.4em;min-height:2.2em;flex:none;overflow:hidden;display:flex;align-items:center;justify-content:center}.price{font-size:clamp(13pt,min(calc(var(--cell-height)*.085),calc(var(--cell-width)*.14)),18pt);font-weight:800;color:#e0b258;line-height:1.15;margin-top:1mm;flex:none;white-space:nowrap;text-shadow:0 1px 10px rgba(224,178,88,.14)}.page footer{height:5mm;flex:none;text-align:center;color:#8390a8;font-size:7pt;padding-top:1mm}.page.blank{background:#0b1020}.catalogue-rules{flex:1;min-height:0;display:flex;flex-direction:column;gap:2mm}.catalogue-rule-section{flex:1 1 0;min-height:0;display:flex;flex-direction:column;padding:2.2mm 3mm;background:linear-gradient(135deg,rgba(255,255,255,.055),rgba(255,255,255,.015));border:0.25mm solid rgba(224,178,88,.28);overflow:hidden}.catalogue-rule-section h2{flex:none;margin:0 0 1.5mm;padding:0 0 1mm;border-bottom:.25mm solid rgba(224,178,88,.35);font-size:11.5pt;line-height:1.2;color:#e0b258}.catalogue-rule-copy{flex:1 1 0;min-height:0;min-width:0;display:block;column-count:2;column-gap:4mm;column-fill:auto;overflow:hidden;padding-top:.4mm;font-size:9pt;line-height:1.3}.catalogue-rule-copy p{margin:0 0 1mm;font-size:inherit;line-height:inherit;color:#edf1f8;overflow-wrap:anywhere;text-align:right;break-inside:avoid}.catalogue-rule-copy p.rule-list-line{padding-right:2mm;text-indent:-1.2mm}.catalogue-rule-copy .rule-extra-heading{break-before:column;-webkit-column-break-before:always;break-inside:avoid;margin:0;padding:0;font:inherit;line-height:inherit;color:inherit}.catalogue-rule-copy strong{color:#f3d28e;font-weight:800}.rules-banner{height:32mm;flex:none;display:flex;align-items:center;justify-content:center;margin:0 0 2mm;overflow:hidden}.rules-banner img{display:block;width:100%;height:100%;object-fit:contain}.rules-page .page-head{height:13mm;margin-bottom:3mm}.page.cover{padding:12mm 9mm 9mm;align-items:center;justify-content:space-between;text-align:center;background:radial-gradient(ellipse at 50% 35%,rgba(49,78,133,.55),transparent 48%),radial-gradient(ellipse at 50% 100%,rgba(177,127,39,.2),transparent 40%),linear-gradient(145deg,#080d19 0%,#121d32 52%,#090f1d 100%)}.cover-brand{position:relative;display:flex;align-items:center;justify-content:center;width:calc(100% + 18mm);height:auto;flex:none;margin:0 -9mm 1mm;overflow:hidden}.cover-brand img{position:relative;z-index:1;display:block;width:calc(100% - 18mm);height:auto;max-width:none;object-fit:contain;mix-blend-mode:normal;filter:none}.cover-title{font-size:25pt;font-weight:800;color:#f4e5bf;text-shadow:0 3px 18px rgba(224,178,88,.22);margin-top:1mm}.cover-subtitle{font-size:11pt;font-weight:600;color:#a9c3f0;margin-top:-5mm}.cover-notes{position:relative;width:100%;height:112mm;flex:none;margin:0 auto}.cover-note{position:absolute;width:91%;height:36mm;object-fit:contain;filter:drop-shadow(0 3px 4px rgba(0,0,0,.45))}.cover-note.note-one{top:1mm;left:2%;transform:rotate(-7deg);z-index:1}.cover-note.note-two{top:25mm;right:1%;transform:rotate(5deg);z-index:2}.cover-note.note-three{top:49mm;left:2%;transform:rotate(-4deg);z-index:3}.cover-note.note-four{top:73mm;right:1%;transform:rotate(6deg);z-index:4}.cover-footer{font-size:8pt;font-weight:600;color:#c6d2e8;letter-spacing:.3px}@page{size:A4 portrait;margin:0}@media screen{body{background:#080d18}.page{margin:12px auto;box-shadow:0 5px 28px rgba(0,0,0,.4)}}.pdf-export #catalogue-export{width:210mm;margin:0;padding:0}.pdf-export .page{margin:0!important;box-shadow:none!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}@media print{html,body{margin:0!important;padding:0!important;background:#080d18!important}.page{margin:0!important;page-break-after:always;break-after:page;-webkit-print-color-adjust:exact;print-color-adjust:exact}.page:last-child{page-break-after:auto;break-after:auto}}</style></head><body class="pdf-export"><main id="catalogue-export">'+documentPages+'</main><script>window.addEventListener("load",async function(){var fadeCover=function(){return new Promise(function(resolve,reject){var img=document.querySelector(".cover-brand img");if(!img){resolve();return}var process=function(){try{var canvas=document.createElement("canvas"),ctx=canvas.getContext("2d",{willReadFrequently:true});canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;ctx.drawImage(img,0,0);var frame=ctx.getImageData(0,0,canvas.width,canvas.height),data=frame.data,w=canvas.width,h=canvas.height,smooth=function(v){v=Math.max(0,Math.min(1,v));return v*v*(3-2*v)};for(var y=0;y<h;y++){var vy=smooth(y/(h*.30))*smooth((h-1-y)/(h*.30));for(var x=0;x<w;x++){var vx=smooth(x/(w*.16))*smooth((w-1-x)/(w*.16));var k=(y*w+x)*4;data[k+3]=Math.round(data[k+3]*vx*vy)}}ctx.putImageData(frame,0,0);img.onload=function(){resolve()};img.onerror=reject;img.src=canvas.toDataURL("image/png")}catch(e){reject(e)}};if(img.complete&&img.naturalWidth)process();else{img.onload=process;img.onerror=reject}})};try{await fadeCover()}catch(e){console.error("Cover alpha fade failed",e)}var printNow=function(){document.querySelectorAll(".catalogue-rule-section").forEach(function(section){var copy=section.querySelector(".catalogue-rule-copy");if(!copy)return;var fits=function(){return copy.scrollWidth<=copy.clientWidth+2&&copy.scrollHeight<=copy.clientHeight+2};copy.style.columnCount="2";for(var size=9;size>=7.2&&!fits();size-=.2)copy.style.fontSize=size.toFixed(1)+"pt";if(!fits()){copy.style.columnCount="3";for(var smaller=7.2;smaller>=6.2&&!fits();smaller-=.2)copy.style.fontSize=smaller.toFixed(1)+"pt"}});setTimeout(function(){window.print()},250)};if(document.fonts&&document.fonts.ready)await document.fonts.ready;printNow()})<\/script></body></html>');
  w.document.close();
  catalogueMessage("הקטלוג מוכן. בחלון ההדפסה בחר יעד \"שמירה כ-PDF\", גודל A4 לאורך, והפעל \"גרפיקת רקע\" כדי לשמור על הצבעים והדהייה.");
}
$("catalogueColumns").addEventListener("change",()=>{catalogueSettings();catalogueMessage("הפריסה עודכנה. ההגדרות יחולו בייצוא הבא.")});
$("catalogueRows").addEventListener("change",()=>{catalogueSettings();catalogueMessage("הפריסה עודכנה. ההגדרות יחולו בייצוא הבא.")});
$("catalogueDetails").addEventListener("toggle",()=>{if($("catalogueDetails").open)loadCatalogue()});
$("catalogueRefresh").addEventListener("click",loadCatalogue);
$("cataloguePrint").addEventListener("click",()=>printCatalogue(false));
$("catalogueDownload").addEventListener("click",()=>printCatalogue(true));

async function api(url,options={}){
  const response=await fetch(url,{credentials:"same-origin",cache:"no-store",...options,headers:{"Content-Type":"application/json",...(options.headers||{})}});
  let data={};try{data=await response.json()}catch{}
  if(!response.ok){if(response.status===401)showLogin();const error=new Error(data.error||"הפעולה נכשלה");error.status=response.status;throw error}
  return data;
}
function message(el,text,error=false){el.textContent=text;el.hidden=!text;el.classList.toggle("error",error);if(el.id==="listMsg"){const bottom=$("listMsgBottom");if(bottom){bottom.textContent=text;bottom.hidden=!text;bottom.classList.toggle("error",error)}}}
function showLogin(text=""){ $("login").hidden=false;$("app").hidden=true;$("logout").hidden=true;if(text)message($("loginMsg"),text,true); }
function showApp(){ $("login").hidden=true;$("app").hidden=false;$("logout").hidden=false;setAdminTab(activeAdminTab); }
function escapeHtml(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function updateSaveButtons(){
  const hasChanges=pending.size>0||pendingNew.length>0;
  $("saveAll").hidden=!hasChanges;
  $("saveAllBottom").hidden=!hasChanges;
}
function render(){
  const root=$("products");
  if(!products.length){root.innerHTML='<div class="empty">אין מוצרים במאגר.</div>';updateSaveButtons();return}
  root.innerHTML=products.map(p=>{
    const firstImage=(p.images&&p.images[0])||p.image;
    const image=firstImage&&(/^(https:\/\/|\/img\/|\/api\/images\/)/i.test(firstImage))
      ?'<img class="thumb" src="'+escapeHtml(firstImage)+'" alt="">'
      :'<div class="thumb" style="display:grid;place-items:center;font-size:1.8rem">'+escapeHtml(p.emoji||"🎁")+'</div>';
    const staged=pending.has(p.recordId)||pendingNew.some(x=>x.tempId===p.recordId);
    return '<div class="product-entry" data-product-entry="'+escapeHtml(p.recordId)+'"><div class="item">'+image+'<div class="itemmain"><strong>'+escapeHtml(p.name)+'</strong><small> · '+escapeHtml(p.price)+' הרשקלים · מלאי: '+(p.stock===null?"לא מוגדר":escapeHtml(p.stock))+(p.hidden?" · מוסתר":"")+(staged?" · ממתין לשמירה":"")+'</small></div><button type="button" class="secondary" data-edit="'+escapeHtml(p.recordId)+'">עריכה</button></div></div>';
  }).join("");
  if(editorOpen){
    if(editing){
      const entry=Array.from(root.querySelectorAll("[data-product-entry]")).find(el=>el.dataset.productEntry===String(editing));
      if(entry)entry.replaceChildren($("editor"));
      else $("editorHome").appendChild($("editor"));
    }else $("editorHome").appendChild($("editor"));
    $("editor").hidden=false;
  }
  updateSaveButtons();
}
function requestsMessage(text,error=false){message($("requestsMsg"),text,error)}
function renderRequests(rows){
 const root=$("requestsList");
 const isComplete=r=>Array.isArray(r.items)&&r.items.length>0&&r.items.every(it=>it.status==="approved"||it.status==="cancelled");
 const inProgress=rows.filter(r=>!isComplete(r));
 const completed=rows.filter(isComplete);
 $("ordersCount").textContent=String(inProgress.length);
 function renderGroups(source,emptyText){
  if(!source.length)return '<div class="empty">'+emptyText+'</div>';
  const groups=new Map();
  source.forEach(r=>{
   const dt=r.createdAt?new Date(r.createdAt):null;
   const validDate=dt&&!Number.isNaN(dt.getTime());
   const day=validDate?dt.getFullYear()+"-"+String(dt.getMonth()+1).padStart(2,"0")+"-"+String(dt.getDate()).padStart(2,"0"):"ללא תאריך";
   const applicant=String(r.customerName||"ללא שם").trim()||"ללא שם";
   const key=day+"|"+applicant.normalize("NFKC").replace(/\\s+/g," ").toLowerCase();
   if(!groups.has(key))groups.set(key,{day,dt:validDate?dt:null,applicant,requests:[]});
   groups.get(key).requests.push(r);
  });
  const ordered=Array.from(groups.values()).sort((a,b)=>String(b.day).localeCompare(String(a.day))||a.applicant.localeCompare(b.applicant,"he"));
  return ordered.map(group=>{
   const dateLabel=group.dt?group.dt.toLocaleDateString("he-IL",{day:"numeric",month:"long",year:"numeric"}):"תאריך לא ידוע";
   const total=group.requests.reduce((sum,r)=>sum+(Number(r.total)||0),0);
   const itemCount=group.requests.reduce((sum,r)=>sum+(r.items||[]).length,0);
   const orders=group.requests.map(r=>{
    const dt=r.createdAt?new Date(r.createdAt):null;
    const time=dt&&!Number.isNaN(dt.getTime())?dt.toLocaleTimeString("he-IL",{hour:"2-digit",minute:"2-digit"}):"";
    const items=(r.items||[]).map((it,i)=>{
     const done=it.status==="approved",cancelled=it.status==="cancelled",busy=it.status==="processing";
     const details=escapeHtml(it.qty)+" יח׳ · "+escapeHtml(it.price)+" הרשקלים ליחידה"+(done?" · אושר, מלאי: "+escapeHtml(it.stockBefore)+" ← "+escapeHtml(it.stockAfter):"");
     const status=done?'<span style="color:#8bd5a5;font-weight:700">אושר ✓</span>':cancelled?'<span class="muted">בוטל</span>':'<div class="actions" style="margin:0"><button type="button" data-request-approve="'+escapeHtml(r.id)+'" data-request-index="'+i+'" '+(busy?'disabled':'')+'>'+(busy?'בטיפול...':'אישור והפחתה מהמלאי')+'</button><button type="button" class="secondary" data-request-cancel="'+escapeHtml(r.id)+'" data-request-index="'+i+'" '+(busy?'disabled':'')+'>ביטול</button></div>';
     return '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 0;border-top:1px solid var(--line)"><div><strong>'+escapeHtml(it.name)+'</strong><div class="muted" style="margin:0">'+details+'</div></div>'+status+'</div>';
    }).join("");
    return '<section style="border-top:1px solid var(--line);padding-top:12px;margin-top:12px"><div class="topline"><strong>הזמנה'+(time?' · '+escapeHtml(time):'')+'</strong><strong>'+escapeHtml(r.total)+' הרשקלים</strong></div>'+(r.notes?'<p class="muted" style="margin:6px 0">הערות: '+escapeHtml(r.notes)+'</p>':'')+items+'</section>';
   }).join("");
   return '<details class="panel" style="margin:8px 0;padding:12px 14px"><summary style="cursor:pointer;list-style-position:inside"><div style="display:inline-flex;vertical-align:middle;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;width:calc(100% - 22px)"><div><strong>'+escapeHtml(group.applicant)+'</strong><div class="muted" style="margin:0;font-size:.84rem">'+escapeHtml(dateLabel)+'</div></div><div style="text-align:left"><strong>'+total.toLocaleString("he-IL")+' הרשקלים</strong><div class="muted" style="margin:0;font-size:.82rem">'+group.requests.length+' הזמנות · '+itemCount+' פריטים</div></div></div></summary><div style="padding-top:8px">'+orders+'</div></details>';
  }).join("");
 }
 root.innerHTML=
  '<details style="margin-top:8px"><summary style="cursor:pointer;font-weight:800;color:#f2c75c;padding:10px 2px">בטיפול ('+inProgress.length+')</summary><div id="inProgressOrders">'+renderGroups(inProgress,"אין הזמנות בטיפול.")+'</div></details>'+
  '<details style="margin-top:8px"><summary style="cursor:pointer;font-weight:800;color:#f2c75c;padding:10px 2px">הזמנות שהושלמו ('+completed.length+')</summary><div id="completedOrders">'+renderGroups(completed,"אין הזמנות שהושלמו.")+'</div></details>';
}
async function loadRequests(){
 try{const data=await api("/api/order-requests");renderRequests(data.requests||[]);}
 catch(e){requestsMessage("טעינת הבקשות נכשלה: "+e.message,true)}
}
async function approveRequest(id,index,button){
 if(!confirm("לאשר את המוצר ולהפחית את הכמות המבוקשת מהמלאי?"))return;
 button.disabled=true;button.textContent="מעדכן מלאי...";
 try{
  const data=await api("/api/order-requests",{method:"PATCH",body:JSON.stringify({id,index})});
  requestsMessage("המלאי עודכן: "+data.updated.name+" · "+data.updated.before+" ← "+data.updated.after);
  await loadRequests();
 }catch(e){requestsMessage("האישור נכשל: "+e.message,true);button.disabled=false;button.textContent="אישור והפחתה מהמלאי"}
}
$("requestsRefresh").addEventListener("click",loadRequests);
$("requestsList").addEventListener("click",e=>{
 const approve=e.target.closest("button[data-request-approve]");
 if(approve){approveRequest(approve.dataset.requestApprove,Number(approve.dataset.requestIndex),approve);return}
 const cancel=e.target.closest("button[data-request-cancel]");
 if(cancel)cancelRequest(cancel.dataset.requestCancel,Number(cancel.dataset.requestIndex),cancel);
});
async function cancelRequest(id,index,button){
 if(!confirm("לבטל את פריט הבקשה? לא יבוצע שינוי במלאי."))return;
 button.disabled=true;button.textContent="מבטל...";
 try{await api("/api/order-requests",{method:"PATCH",body:JSON.stringify({id,index,action:"cancel"})});requestsMessage("הבקשה בוטלה. המלאי לא שונה.");await loadRequests()}
 catch(e){requestsMessage("ביטול הבקשה נכשל: "+e.message,true);button.disabled=false;button.textContent="ביטול"}
}
async function loadManagers(){
 const root=$("managersList"),status=$("managersMsg");
 message(status,"טוען רשימת מנהלים...");
 root.replaceChildren();
 try{
  const data=await api("/api/family/admin/managers");
  const emails=Array.isArray(data.managers)?data.managers:[];
  message(status,emails.length?"נמצאו "+emails.length+" מנהלים פעילים.":"לא נמצאו מנהלים פעילים.");
  emails.forEach(email=>{
   const row=document.createElement("div");
   row.className="manager-email";
   row.textContent=email;
   root.appendChild(row);
  });
 }catch(error){message(status,error.message,true)}
}
$("managerAddForm").addEventListener("submit",async event=>{
 event.preventDefault();
 const raw=$("managerEmails").value.trim();
 const emails=raw.split(/[,;\s]+/).map(value=>value.trim()).filter(Boolean);
 const button=$("managerAddButton");
 if(!emails.length){message($("managersMsg"),"הזן לפחות כתובת מייל אחת.",true);return}
 button.disabled=true;message($("managersMsg"),"מוסיף מנהלים...");
 try{
  const result=await api("/api/family/admin/managers",{method:"POST",body:JSON.stringify({emails})});
  $("managerEmails").value="";
  const added=result.added||[],existing=result.alreadyActive||[];
  let summary=added.length?"נוספו "+added.length+" מנהלים: "+added.join(", ")+". ":"";
  if(existing.length)summary+="כבר היו פעילים: "+existing.join(", ")+".";
  message($("managersMsg"),summary||"לא בוצעו שינויים.");
  await loadManagers();
  if(summary)message($("managersMsg"),summary);
 }catch(error){message($("managersMsg"),error.message,true)}
 finally{button.disabled=false}
});
$("managersRefresh").addEventListener("click",loadManagers);

function stockRequestsMessage(text,error=false){message($("stockRequestsMsg"),text,error)}
function renderStockRequests(rows){const root=$("stockRequestsList");$("stockRequestsCount").textContent=String(rows.length);if(!rows.length){root.innerHTML='<div class="empty">אין בקשות חידוש מלאי פתוחות.</div>';return}root.innerHTML=rows.map(r=>{const dt=r.createdAt?new Date(r.createdAt):null;const when=dt&&!Number.isNaN(dt.getTime())?dt.toLocaleString("he-IL"):"";return '<div class="item" style="cursor:default"><div class="itemmain"><strong>'+escapeHtml(r.name)+'</strong><small>נשלח: '+escapeHtml(when)+'</small></div><button type="button" data-stock-done="'+escapeHtml(r.id)+'">סימון כחודש</button></div>'}).join("")}
async function loadStockRequests(){try{const data=await api("/api/stock-requests");renderStockRequests(data.requests||[]);stockRequestsMessage("נטענו "+(data.requests||[]).length+" בקשות פתוחות.")}catch(e){stockRequestsMessage("טעינת בקשות חידוש המלאי נכשלה: "+e.message,true)}}
$("stockRequestsRefresh").addEventListener("click",loadStockRequests);
$("stockRequestsList").addEventListener("click",async e=>{const b=e.target.closest("button[data-stock-done]");if(!b)return;b.disabled=true;try{await api("/api/stock-requests",{method:"PATCH",body:JSON.stringify({id:b.dataset.stockDone,action:"complete"})});await loadStockRequests()}catch(err){stockRequestsMessage("עדכון הבקשה נכשל: "+err.message,true);b.disabled=false}});

async function loadDiscount(){const data=await api("/api/admin/discount");globalDiscount=Number(data.discount)||0;$("globalDiscount").value=String(globalDiscount);$("discountMinPrice").value=String(Number(data.minProductPrice)||0);$("discountDurationHours").value=String(Number(data.durationHours)||24)}
async function saveDiscount(){const raw=$("globalDiscount").value.trim(),minRaw=$("discountMinPrice").value.trim(),hoursRaw=$("discountDurationHours").value.trim(),minProductPrice=minRaw===""?0:Number(minRaw),durationHours=Number(hoursRaw);if(!/^\d{1,2}$/.test(raw)||Number(raw)>99){message($("discountMsg"),"יש להזין אחוז הנחה שלם בין 0 ל-99.",true);return}if(!Number.isFinite(minProductPrice)||minProductPrice<0||minProductPrice>100000){message($("discountMsg"),"יש להזין מחיר מינימום תקין שאינו שלילי.",true);return}if(!Number.isInteger(durationHours)||durationHours<1||durationHours>8760){message($("discountMsg"),"יש להזין משך הנחה שלם בין 1 ל-8760 שעות.",true);return}const button=$("saveGlobalDiscount");button.disabled=true;message($("discountMsg"),"שומר את ההגדרות...");try{const data=await api("/api/admin/discount",{method:"PUT",body:JSON.stringify({discount:Number(raw),minProductPrice,durationHours})});globalDiscount=Number(data.discount)||0;$("globalDiscount").value=String(globalDiscount);$("discountMinPrice").value=String(Number(data.minProductPrice)||0);$("discountDurationHours").value=String(Number(data.durationHours)||durationHours);message($("discountMsg"),"נשמרו ההגדרות. ההנחה תסתיים אוטומטית בעוד "+durationHours+" שעות.")}catch(error){message($("discountMsg"),"שמירת ההגדרות נכשלה: "+error.message,true)}finally{button.disabled=false}}
$("saveGlobalDiscount").addEventListener("click",saveDiscount);
async function load(){message($("listMsg"),"טוען מוצרים...");try{await loadDiscount();const data=await api("/api/admin/products");products=(data.products||[]).sort((a,b)=>(Number(a.price)||0)-(Number(b.price)||0)||String(a.name||"").localeCompare(String(b.name||""),"he"));render();message($("listMsg"),"נטענו "+products.length+" מוצרים.");await loadBanners();await loadBulletin();await loadLottery();await loadRequests();await loadStockRequests()}catch(e){message($("listMsg"),e.message,true);if(e.status===401)throw e}}
function resetForm(){
  editing=null;editorOpen=false;$("productForm").reset();
  $("editorTitle").textContent="מוצר חדש";$("save").textContent="הוסף לרשימת השמירה";
  $("deleteProduct").hidden=true;
  message($("formMsg"),"");$("editor").hidden=true;
  $("editorHome").appendChild($("editor"));
  render();
}
function edit(p){
  setAdminTab("products");
  // Keep a single editor open: detach it from the previous product before opening another.
  $("editor").hidden=true;
  $("editorHome").appendChild($("editor"));
  editing=p?p.recordId:null;editorOpen=true;
  $("editorTitle").textContent=p?"עריכת מוצר":"מוצר חדש";
  $("save").textContent="הוסף לרשימת השמירה";
  $("deleteProduct").hidden=!p;
  $("name").value=p?.name||"";$("price").value=p?.price??"";
  $("stock").value=p?.stock??"";
  $("images").value=(p?.images&&p.images.length?p.images:(p?.image?[p.image]:[])).join("\n");
  $("imageFile").value="";$("description").value=p?.description||"";
  $("tagSale").checked=(p?.tags||[]).includes("מבצע");$("tagNew").checked=(p?.tags||[]).includes("חדש");
  $("showZero").checked=!!p?.showZero;$("hidden").checked=!!p?.hidden;
  message($("formMsg"),"");render();$("editor").hidden=false;
  $("editor").scrollIntoView({behavior:"smooth",block:"start"});
}
function readPayload(){
  const tags=[];if($("tagSale").checked)tags.push("מבצע");if($("tagNew").checked)tags.push("חדש");
  return {
    name:$("name").value,price:$("price").value,
    stock:$("stock").value===""?null:$("stock").value,
    images:$("images").value.split("\n").map(x=>x.trim()).filter(Boolean),
    description:$("description").value,tags,
    showZero:$("showZero").checked,hidden:$("hidden").checked
  };
}
function applyPayload(product,payload){
  return {...product,name:payload.name,price:Number(payload.price)||0,
    stock:payload.stock===""||payload.stock===null?null:Number(payload.stock),
    emoji:product?.emoji||"🎁",images:payload.images,image:payload.images[0]||"",
    description:payload.description,tags:payload.tags,
    showZero:payload.showZero,hidden:payload.hidden};
}
async function saveAll(){
  const top=$("saveAll"),bottom=$("saveAllBottom");
  top.disabled=true;bottom.disabled=true;message($("listMsg"),"שומר את כל השינויים...");
  let saved=0;const failures=[];
  for(const [recordId,payload] of Array.from(pending.entries())){
    try{
      const data=await api("/api/admin/products",{method:"PATCH",body:JSON.stringify({...payload,recordId})});
      pending.delete(recordId);
      products=products.map(p=>p.recordId===recordId?data.product:p);
      saved++;
    }catch(err){failures.push((products.find(p=>p.recordId===recordId)?.name||"מוצר")+": "+err.message)}
  }
  for(const item of pendingNew.slice()){
    try{
      const data=await api("/api/admin/products",{method:"POST",body:JSON.stringify(item.payload)});
      pendingNew=pendingNew.filter(x=>x.tempId!==item.tempId);
      products=products.map(p=>p.recordId===item.tempId?data.product:p);
      saved++;
    }catch(err){failures.push(item.payload.name+": "+err.message)}
  }
  render();top.disabled=false;bottom.disabled=false;
  if(failures.length)message($("listMsg"),"נשמרו "+saved+" שינויים. "+failures.length+" לא נשמרו: "+failures.join(" | "),true);
  else message($("listMsg"),saved?"כל "+saved+" השינויים נשמרו בהצלחה.":"אין שינויים שממתינים לשמירה.");
}
async function initializeGoogleAdminLogin(){
 try{
  const config=await fetch("/api/family/auth/config",{credentials:"same-origin",cache:"no-store"}).then(r=>r.json());
  if(!config.clientId||!config.nonce)throw new Error("התחברות Google אינה זמינה כרגע.");
  const script=document.createElement("script");script.src="https://accounts.google.com/gsi/client";script.async=true;script.defer=true;
  script.onload=()=>{
   if(!window.google?.accounts?.id){message($("loginMsg"),"לא ניתן לטעון התחברות Google.",true);return}
   google.accounts.id.initialize({client_id:config.clientId,nonce:config.nonce,callback:async response=>{
    const button=$("googleSignInButton");button.style.opacity=".55";
    try{
     const result=await api("/api/family/auth/google",{method:"POST",body:JSON.stringify({credential:response.credential,nonce:config.nonce})});
     const session=await api("/api/family/auth/session");
     if(result.role!=="ADMIN"||session.role!=="ADMIN")throw new Error("חשבון Google זה אינו מוגדר כמנהל באתר.");
     message($("loginMsg"),"");showApp();await load();
    }catch(error){showLogin(error.message);button.style.opacity="1";initializeGoogleAdminLogin()}
   }});
   google.accounts.id.renderButton($("googleSignInButton"),{type:"standard",theme:"filled_black",size:"large",text:"signin_with",shape:"rectangular",locale:"he",width:280});
  };
  script.onerror=()=>message($("loginMsg"),"טעינת Google נכשלה. בדוק את החיבור ונסה שוב.",true);
  document.head.appendChild(script);
 }catch(error){message($("loginMsg"),error.message||"לא ניתן להתחבר כרגע.",true)}
}

$("logout").addEventListener("click",async()=>{
  try{
    await api("/api/family/auth/logout",{method:"POST",body:"{}"});
    pending.clear();pendingNew=[];location.replace("/");
  }catch(err){message($("listMsg"),"היציאה נכשלה: "+err.message,true)}
});
$("add").addEventListener("click",()=>edit(null));
$("cancel").addEventListener("click",resetForm);
$("deleteProduct").addEventListener("click",async()=>{
  if(!editing)return;
  const id=editing,p=products.find(x=>x.recordId===id);if(!p)return;
  if(!confirm("למחוק לצמיתות את המוצר \""+p.name+"\"? אי אפשר לשחזר פעולה זו."))return;
  if(String(id).indexOf("draft-")===0){
    pendingNew=pendingNew.filter(x=>x.tempId!==id);
    products=products.filter(x=>x.recordId!==id);
    resetForm();render();message($("listMsg"),"המוצר הוסר מהרשימה.");return;
  }
  const button=$("deleteProduct");button.disabled=true;message($("formMsg"),"מוחק את המוצר...");
  try{
    await api("/api/admin/products",{method:"DELETE",body:JSON.stringify({recordId:id,permanent:true})});
    pending.delete(id);
    products=products.filter(x=>x.recordId!==id);
    resetForm();render();message($("listMsg"),"המוצר \""+p.name+"\" נמחק.");
  }catch(err){message($("formMsg"),"המחיקה נכשלה: "+err.message,true)}
  finally{button.disabled=false}
});
$("products").addEventListener("click",e=>{
  const button=e.target.closest("button[data-edit]");if(!button)return;
  e.preventDefault();e.stopPropagation();
  const p=products.find(x=>x.recordId===button.dataset.edit);if(p)edit(p);
});
$("imageFile").addEventListener("change",async()=>{
 const files=Array.from($("imageFile").files||[]);if(!files.length)return;
 if(files.some(file=>file.size>5*1024*1024)){message($("formMsg"),"כל תמונה חייבת להיות עד 5MB",true);$("imageFile").value="";return}
 const urls=$("images").value.split("\n").map(x=>x.trim()).filter(Boolean);
 try{for(let i=0;i<files.length;i++){message($("formMsg"),"מעלה תמונה "+(i+1)+" מתוך "+files.length+"...");const form=new FormData();form.append("file",files[i]);const response=await fetch("/api/admin/upload",{method:"POST",credentials:"same-origin",body:form});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||"העלאת התמונה נכשלה");urls.push(data.url)}$("images").value=Array.from(new Set(urls)).join("\n");message($("formMsg"),"התמונות הועלו. שמור את המוצר כדי לקשר אותן אליו.");}
 catch(err){$("images").value=urls.join("\n");message($("formMsg"),err.message,true)}
 $("imageFile").value="";
});
$("productForm").addEventListener("submit",e=>{
  e.preventDefault();
  const payload=readPayload();
  if(editing&&String(editing).indexOf("draft-")===0){
    const item=pendingNew.find(x=>x.tempId===editing);
    if(item)item.payload=payload;
    products=products.map(p=>p.recordId===editing?applyPayload(p,payload):p);
  }else if(editing){
    pending.set(editing,payload);
    products=products.map(p=>p.recordId===editing?applyPayload(p,payload):p);
  }else{
    const tempId="draft-"+Date.now()+"-"+Math.random().toString(36).slice(2,7);
    pendingNew.push({tempId,payload});
    products.push(applyPayload({recordId:tempId},payload));
  }
  resetForm();render();message($("listMsg"),"השינוי נוסף לרשימת השמירה. אפשר לערוך מוצרים נוספים לפני השמירה.");
});
$("saveAll").addEventListener("click",saveAll);
$("saveAllBottom").addEventListener("click",saveAll);


(async()=>{
 try{
  const session=await api("/api/family/auth/session");
  if(session.authenticated&&session.role==="ADMIN"){showApp();await load();return}
  showLogin();
 }catch{showLogin()}
 initializeGoogleAdminLogin();
})();
})();
