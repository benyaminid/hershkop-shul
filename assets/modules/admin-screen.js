(function(){
"use strict";
function create({$,api,message}){
 const root=$("screenManagerMsg");
 let state=null,currentDisplay=null;
 function render(){
  $("screenEnabled").checked=state?.enabled===true;
  const seen=Number(state?.lastSeen)||0,age=seen?Date.now()-seen:Infinity;
  $("screenConnection").textContent=age<150000?"מחובר עכשיו":seen?"לא התקבל דיווח מאז "+new Date(seen).toLocaleString("he-IL"):"טרם התקבל דיווח מהמחשב";
  $("screenConnection").className="notice"+(age<150000?"":" error");
 }
 function setPreview(id,media,emptyText){
  const box=$(id);box.replaceChildren();
  if(!media?.url){const empty=document.createElement("div");empty.className="screen-preview-empty";empty.textContent=emptyText;box.appendChild(empty);return}
  if(media.type==="application/pdf"){const pdf=document.createElement("div");pdf.className="screen-preview-empty";pdf.textContent="📄 קובץ PDF: "+(media.name||"מסמך PDF");box.appendChild(pdf);return}
  const img=document.createElement("img");img.src=media.url;img.alt=media.name||"תצוגת תמונה";img.loading="lazy";img.onerror=()=>{box.replaceChildren();const failed=document.createElement("div");failed.className="screen-preview-empty";failed.textContent="לא ניתן לטעון את התמונה";box.appendChild(failed)};box.appendChild(img);
 }
 function renderMedia(){
  const fixed=state?.media;
  $("screenMediaCurrent").textContent=fixed?"קובץ שיוצג במקום המודעות: "+(fixed.name||"קובץ"):"לא הועלה קובץ עצמאי.";
  $("screenMediaDelete").hidden=!fixed;
  const fallback=state?.defaultMedia;
  $("screenDefaultCurrent").textContent=fallback?"תמונת ברירת מחדל: "+(fallback.name||"תמונה"):"לא הוגדרה תמונת ברירת מחדל.";
  $("screenDefaultDelete").hidden=!fallback;
  setPreview("screenDefaultPreview",fallback,"תמונת ברירת המחדל תופיע כאן לאחר העלאה.");
  const chosen=fixed||currentDisplay?.media||fallback;
  const caption=fixed?"הקובץ העצמאי מוגדר להצגה":currentDisplay?.media?"המודעה האחרונה שמוגדרת להצגה":fallback?"אין מודעה פעילה. תוצג תמונת ברירת המחדל.":"לא הוגדר תוכן להצגה.";
  $("screenCurrentCaption").textContent=caption;
  setPreview("screenCurrentPreview",chosen,"אין כרגע תמונה שמוגדרת להצגה במסך.");
 }
 async function loadCurrentDisplay(){
  try{
   const data=await api("/api/banners");
   const banners=(Array.isArray(data.banners)?data.banners:[]).filter(b=>b&&b.type==="image"&&typeof b.src==="string");
   banners.sort((a,b)=>(Number(b.publishedAt)||0)-(Number(a.publishedAt)||0)||String(b.date||"").localeCompare(String(a.date||"")));
   currentDisplay=banners[0]?{media:{url:banners[0].src,type:"image",name:banners[0].alt||banners[0].date||"מודעה אחרונה"}}:null;
  }catch{currentDisplay=null}
 }
 async function load(){
  message(root,"טוען הגדרות מסך שבת...");
  try{
   state=await api("/api/admin/screen-config");
   if(!state.key){const bytes=new Uint8Array(32);crypto.getRandomValues(bytes);state.key=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");state.enabled=false;await save(false)}
   render();await loadCurrentDisplay();renderMedia();message(root,"הגדרות המסך נטענו.");
  }catch(e){message(root,"טעינת הגדרות המסך נכשלה: "+e.message,true)}
 }
 async function save(showMessage=true){
  try{await api("/api/admin/screen-config",{method:"PUT",body:JSON.stringify({key:state.key,enabled:state.enabled===true})});if(showMessage)message(root,"הגדרות המסך נשמרו.");render()}
  catch(e){if(showMessage)message(root,"שמירת הגדרות המסך נכשלה: "+e.message,true);throw e}
 }
 $("screenEnabled").addEventListener("change",async e=>{if(!state)return;state.enabled=e.target.checked;try{await save()}catch{e.target.checked=!state.enabled;state.enabled=!state.enabled}});
 async function upload(slot,fileInputId){
  const file=$(fileInputId).files?.[0];if(!file)return;
  const isPdf=file.type==="application/pdf"||/\.pdf$/i.test(file.name);
  const isDefault=slot==="default";
  const allowedImage=["image/jpeg","image/png","image/webp","image/gif"].includes(file.type);
  if(isDefault&&(!allowedImage||isPdf)){message(root,"תמונת ברירת מחדל חייבת להיות JPG, PNG, WEBP או GIF.",true);$(fileInputId).value="";return}
  if(!isDefault&&!isPdf&&!allowedImage){message(root,"אפשר להעלות תמונה מסוג JPG, PNG, WEBP או GIF, או קובץ PDF.",true);$(fileInputId).value="";return}
  if(file.size<=0||file.size>(isPdf?20:10)*1024*1024){message(root,isPdf?"גודל קובץ PDF חייב להיות עד 20MB.":"גודל התמונה חייב להיות עד 10MB.",true);$(fileInputId).value="";return}
  const form=new FormData();form.append("file",file);
  const input=$(fileInputId);input.disabled=true;message(root,"מעלה "+(isDefault?"תמונת ברירת מחדל":"קובץ להצגה")+"...");
  try{
   const response=await fetch("/api/admin/screen-media"+(isDefault?"?slot=default":""),{method:"POST",credentials:"same-origin",body:form});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(data.error||"העלאת הקובץ נכשלה");
   state[isDefault?"defaultMedia":"media"]=data.media;await loadCurrentDisplay();renderMedia();message(root,isDefault?"תמונת ברירת המחדל נשמרה. היא תוצג כשאין מודעות פעילות.":"הקובץ הועלה ונשמר. המסך יציג אותו במקום מודעות האתר.");
  }catch(e){message(root,"העלאת הקובץ נכשלה: "+e.message,true)}
  finally{input.disabled=false;input.value=""}
 }
 $("screenMediaFile").addEventListener("change",()=>upload("media","screenMediaFile"));
 $("screenDefaultFile").addEventListener("change",()=>upload("default","screenDefaultFile"));
 async function remove(slot){
  const isDefault=slot==="default",field=isDefault?"defaultMedia":"media",button=$(isDefault?"screenDefaultDelete":"screenMediaDelete");
  if(!state?.[field]||!confirm(isDefault?"להסיר את תמונת ברירת המחדל?":"להסיר את הקובץ העצמאי?"))return;
  button.disabled=true;message(root,"מסיר...");
  try{const response=await fetch("/api/admin/screen-media"+(isDefault?"?slot=default":""),{method:"DELETE",credentials:"same-origin"});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||"ההסרה נכשלה");state[field]=null;await loadCurrentDisplay();renderMedia();message(root,isDefault?"תמונת ברירת המחדל הוסרה.":"הקובץ הוסר. המסך יחזור להציג מודעות.");}
  catch(e){message(root,"ההסרה נכשלה: "+e.message,true)}
  finally{button.disabled=false}
 }
 $("screenMediaDelete").addEventListener("click",()=>remove("media"));
 $("screenDefaultDelete").addEventListener("click",()=>remove("default"));
 return {load};
}
window.HershkopAdminScreen={create};
})();