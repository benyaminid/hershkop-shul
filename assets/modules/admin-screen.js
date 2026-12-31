(function(){
"use strict";
function create({$,api,message}){
 const root=$("screenManagerMsg");
 let state=null;
 function displayUrl(){return state?.key?location.origin+"/screen.html#key="+encodeURIComponent(state.key):""}
 function render(){
  const url=displayUrl();
  $("screenDisplayLink").textContent=url||"קישור התצוגה עדיין לא נוצר";
  $("screenEnabled").checked=state?.enabled===true;
  const seen=Number(state?.lastSeen)||0,age=seen?Date.now()-seen:Infinity;
  $("screenConnection").textContent=age<150000?"מחובר עכשיו":seen?"לא התקבל דיווח מאז "+new Date(seen).toLocaleString("he-IL"):"טרם התקבל דיווח מהמחשב";
  $("screenConnection").className="notice"+(age<150000?"":" error");
  const errorBox=$("screenReportedError");if(state?.lastError){errorBox.hidden=false;errorBox.textContent="שגיאה אחרונה שנשלחה מהמסך ("+(state.errorReceivedAt?new Date(state.errorReceivedAt).toLocaleString("he-IL"):"ללא מועד")+"): "+state.lastError}else{errorBox.hidden=true;errorBox.textContent=""}
  $("screenSetupCommand").value='powershell -ExecutionPolicy Bypass -File "$HOME\\Downloads\\screen-setup.ps1" -ScreenUrl "'+url+'"';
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
 $("screenCopyLink").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(displayUrl());message(root,"קישור המסך הועתק.")}catch{message(root,"לא ניתן להעתיק אוטומטית. סמן והעתק את הקישור שמוצג.")}});
 $("screenCopyCommand").addEventListener("click",async()=>{try{await navigator.clipboard.writeText($("screenSetupCommand").value);message(root,"פקודת ההתקנה הועתקה.")}catch{message(root,"לא ניתן להעתיק אוטומטית. סמן והעתק את הפקודה.")}});
 $("screenSendError").addEventListener("click",async()=>{const value=$("screenErrorInput").value.trim();if(!value){message(root,"יש להדביק תחילה את הודעת השגיאה.",true);return}try{await api("/api/admin/screen-config",{method:"POST",body:JSON.stringify({error:value})});$("screenErrorInput").value="";await load();message(root,"השגיאה נשלחה ונשמרה לבדיקה.")}catch(e){message(root,"שליחת השגיאה נכשלה: "+e.message,true)}});
 $("screenRefresh").addEventListener("click",load);
 async function renderMedia(){
  const box=$("screenMediaCurrent"),button=$("screenMediaDelete");
  const media=state?.media;
  if(!media){box.textContent="לא הועלה קובץ עצמאי. המסך יציג את מודעת התמונה האחרונה.";button.hidden=true;return}
  box.textContent="קובץ נוכחי: "+(media.name||"קובץ עצמאי")+" ("+(media.type==="application/pdf"?"PDF":"תמונה")+")";
  button.hidden=false;
 }
 $("screenMediaFile").addEventListener("change",async()=>{
  const file=$("screenMediaFile").files?.[0];if(!file)return;
  const isPdf=file.type==="application/pdf"||/\.pdf$/i.test(file.name);
  const allowedImage=["image/jpeg","image/png","image/webp","image/gif"].includes(file.type);
  if(!isPdf&&!allowedImage){message(root,"אפשר להעלות תמונה מסוג JPG, PNG, WEBP או GIF, או קובץ PDF.",true);$("screenMediaFile").value="";return}
  if(file.size<=0||file.size>(isPdf?20:10)*1024*1024){message(root,isPdf?"גודל קובץ PDF חייב להיות עד 20MB.":"גודל התמונה חייב להיות עד 10MB.",true);$("screenMediaFile").value="";return}
  const form=new FormData();form.append("file",file);
  const button=$("screenMediaFile");button.disabled=true;message(root,"מעלה את הקובץ...");
  try{
   const response=await fetch("/api/admin/screen-media",{method:"POST",credentials:"same-origin",body:form});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(data.error||"העלאת הקובץ נכשלה");
   state.media=data.media;renderMedia();message(root,"הקובץ הועלה ונשמר. המסך יציג אותו במקום מודעות האתר.");
  }catch(e){message(root,"העלאת הקובץ נכשלה: "+e.message,true)}
  finally{button.disabled=false;$("screenMediaFile").value=""}
 });
 $("screenMediaDelete").addEventListener("click",async()=>{
  if(!state?.media||!confirm("להסיר את הקובץ העצמאי? המסך יחזור להציג את מודעת התמונה האחרונה."))return;
  const button=$("screenMediaDelete");button.disabled=true;message(root,"מסיר את הקובץ...");
  try{const response=await fetch("/api/admin/screen-media",{method:"DELETE",credentials:"same-origin"});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||"הסרת הקובץ נכשלה");state.media=null;renderMedia();message(root,"הקובץ הוסר. המסך יחזור להציג מודעות.");}
  catch(e){message(root,"הסרת הקובץ נכשלה: "+e.message,true)}
  finally{button.disabled=false}
 });
 return {load};

}
window.HershkopAdminScreen={create};
})();
