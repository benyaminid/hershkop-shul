(function(){
"use strict";
const {detectParsha,canvasBlob,parseLotteryInput,parshaFromTitle}=window.HershkopAdminUtils;
const $=id=>document.getElementById(id);
let products=[], editing=null, editorOpen=false, pending=new Map(), pendingNew=[];
let globalDiscount=0;
let banners=[];
let bulletinState=null;
let lotteryState=null;
let selectedBulletinFile=null;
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

const catalogue=window.HershkopAdminCatalogue.create({$,escapeHtml,splitRuleSections,message});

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
