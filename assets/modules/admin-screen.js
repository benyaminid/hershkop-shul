(function(){
"use strict";
function create({$,api,message}){
 const root=$("screenManagerMsg");
 let state=null;
 function render(){
  $("screenEnabled").checked=state?.enabled===true;
  const seen=Number(state?.lastSeen)||0,age=seen?Date.now()-seen:Infinity;
  $("screenConnection").textContent=age<150000?"מחובר עכשיו":seen?"לא התקבל דיווח מאז "+new Date(seen).toLocaleString("he-IL"):"טרם התקבל דיווח מהמחשב";
  $("screenConnection").className="notice"+(age<150000?"":" error");
 }
 function renderMedia(){
  for(const slot of ["media","defaultMedia"]){
   const box=$(slot==="media"?"screenMediaCurrent":"screenDefaultCurrent");
   const button=$(slot==="media"?"screenMediaDelete":"screenDefaultDelete");
   const media=state?.[slot];
   if(!media){box.textContent=slot==="media"?"לא הועלה קובץ. המסך יציג את מודעת האתר או את תמונת ברירת המחדל.":"לא הוגדרה תמונת ברירת מחדל.";button.hidden=true;continue}
   box.textContent=(slot==="media"?"קובץ שיוצג במקום המודעות: ":"תמונת ברירת מחדל: ")+(media.name||"תמונה");
   button.hidden=false;
  }
 }
 async function load(){
  message(root,"טוען הגדרות מסך שבת...");
  try{
   state=await api("/api/admin/screen-config");
   if(!state.key){const bytes=new Uint8Array(32);crypto.getRandomValues(bytes);state.key=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");state.enabled=false;await save(false)}
   render();renderMedia();message(root,"הגדרות המסך נטענו.");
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
   state[isDefault?"defaultMedia":"media"]=data.media;renderMedia();message(root,isDefault?"תמונת ברירת המחדל נשמרה. היא תוצג כשאין מודעות פעילות.":"הקובץ הועלה ונשמר. המסך יציג אותו במקום מודעות האתר.");
  }catch(e){message(root,"העלאת הקובץ נכשלה: "+e.message,true)}
  finally{input.disabled=false;input.value=""}
 }
 $("screenMediaFile").addEventListener("change",()=>upload("media","screenMediaFile"));
 $("screenDefaultFile").addEventListener("change",()=>upload("default","screenDefaultFile"));
 async function remove(slot){
  const isDefault=slot==="default",field=isDefault?"defaultMedia":"media",button=$(isDefault?"screenDefaultDelete":"screenMediaDelete");
  if(!state?.[field]||!confirm(isDefault?"להסיר את תמונת ברירת המחדל?":"להסיר את הקובץ העצמאי?"))return;
  button.disabled=true;message(root,"מסיר...");
  try{const response=await fetch("/api/admin/screen-media"+(isDefault?"?slot=default":""),{method:"DELETE",credentials:"same-origin"});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||"ההסרה נכשלה");state[field]=null;renderMedia();message(root,isDefault?"תמונת ברירת המחדל הוסרה.":"הקובץ הוסר. המסך יחזור להציג מודעות.");}
  catch(e){message(root,"ההסרה נכשלה: "+e.message,true)}
  finally{button.disabled=false}
 }
 $("screenMediaDelete").addEventListener("click",()=>remove("media"));
 $("screenDefaultDelete").addEventListener("click",()=>remove("default"));
 return {load};
}
window.HershkopAdminScreen={create};
})();