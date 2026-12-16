(function(){
"use strict";
function create({$,api,message,showLogin,escapeHtml,detectParsha,canvasBlob,parseLotteryInput,parshaFromTitle}){
 let bulletinState=null;
 let lotteryState=null;
 let selectedBulletinFile=null;
 let scheduledBulletin=null;
function bulletinMessage(text,error=false){message($("bulletinMsg"),text,error)}
function renderBulletin(){
  const box=$("bulletinCurrent");
  if(!bulletinState||!Array.isArray(bulletinState.pages)||!bulletinState.pages.length){
    box.textContent="לא הועלה עדיין עלון דרך לשונית זו. העלון הקיים באתר נשאר ללא שינוי עד להעלאה מוצלחת.";
    return;
  }
  const date=bulletinState&&bulletinState.updatedAt?new Date(bulletinState.updatedAt).toLocaleString("he-IL"):"";
  box.textContent=bulletinState&&Array.isArray(bulletinState.pages)&&bulletinState.pages.length?"העלון הנוכחי: פרשת "+bulletinState.parsha+" · "+bulletinState.pages.length+" עמודים"+(date?" · עודכן: "+date:"")+(bulletinState.sourceName?" · קובץ: "+bulletinState.sourceName:""):"לא הוגדר עדיין עלון פעיל דרך לשונית זו.";
  const scheduledBox=$("bulletinScheduled"),cancel=$("bulletinCancelSchedule");
  if(scheduledBulletin&&scheduledBulletin.publishAt){
    const when=new Date(scheduledBulletin.publishAt);
    scheduledBox.hidden=false;
    scheduledBox.textContent="עלון מתוזמן: פרשת "+scheduledBulletin.parsha+" · "+(scheduledBulletin.pages||[]).length+" עמודים · יפורסם ב-"+when.toLocaleString("he-IL",{dateStyle:"short",timeStyle:"short"})+(scheduledBulletin.sourceName?" · קובץ: "+scheduledBulletin.sourceName:"");
    cancel.hidden=false;
  }else{scheduledBox.hidden=true;scheduledBox.textContent="";cancel.hidden=true;}
}
async function loadBulletin(){
  try{const data=await api("/api/bulletin");bulletinState=data.bulletin||null;scheduledBulletin=data.scheduled||null;renderBulletin()}
  catch(e){$("bulletinCurrent").textContent="לא ניתן לטעון את פרטי העלון: "+e.message}
}

async function uploadBulletin(file,publishAt){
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
  const payload={parsha,pages:urls,sourceName:file.name};
  if(publishAt)payload.publishAt=publishAt;
  const saved=await api("/api/bulletin",{method:"PUT",body:JSON.stringify(payload)});
  bulletinState=saved.bulletin||bulletinState;
  scheduledBulletin=saved.scheduled||null;
  renderBulletin();
  $("bulletinProgressText").textContent="הושלמו "+pdf.numPages+" עמודים.";
  bulletinMessage(publishAt?"העלון הועלה ונשמר לפרסום מתוזמן. העלון הנוכחי באתר לא השתנה.":"העלון עודכן באתר בהצלחה. "+pdf.numPages+" עמודים נשמרו.");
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
    const raw=$("bulletinPublishAt").value;
    let publishAt=null;
    if(raw){const chosen=new Date(raw);if(!Number.isFinite(chosen.getTime())||chosen.getTime()<=Date.now()+30000)throw new Error("יש לבחור מועד פרסום עתידי, לפחות 30 שניות מעכשיו.");publishAt=chosen.toISOString();}
    await uploadBulletin(file,publishAt);
    selectedBulletinFile=null;
    $("bulletinPublishAt").value="";
    $("bulletinStart").hidden=true;
    $("bulletinFile").value="";
  }catch(error){bulletinMessage(error.message||"עדכון העלון נכשל.",true)}
  finally{$("bulletinFile").disabled=false;$("bulletinStart").disabled=false;}
});
$("bulletinCancelSchedule").addEventListener("click",async()=>{
  if(!scheduledBulletin)return;
  if(!confirm("לבטל את פרסום העלון המתוזמן? העלון הפעיל באתר יישאר ללא שינוי."))return;
  const button=$("bulletinCancelSchedule");button.disabled=true;
  try{await api("/api/bulletin",{method:"DELETE"});scheduledBulletin=null;renderBulletin();bulletinMessage("הפרסום המתוזמן בוטל. העלון הפעיל לא השתנה.");}
  catch(e){bulletinMessage("ביטול הפרסום המתוזמן נכשל: "+e.message,true)}
  finally{button.disabled=false}
});
 return {loadBulletin,loadLottery};
}
window.HershkopAdminBulletinLottery={create};
})();
