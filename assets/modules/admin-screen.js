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
   render();message(root,"הגדרות המסך נטענו.");
  }catch(e){message(root,"טעינת הגדרות המסך נכשלה: "+e.message,true)}
 }
 async function save(showMessage=true){
  try{await api("/api/admin/screen-config",{method:"PUT",body:JSON.stringify({key:state.key,enabled:state.enabled===true})});if(showMessage)message(root,"הגדרות המסך נשמרו.");render()}
  catch(e){if(showMessage)message(root,"שמירת הגדרות המסך נכשלה: "+e.message,true);throw e}
 }
 $("screenEnabled").addEventListener("change",async e=>{if(!state)return;state.enabled=e.target.checked;try{await save()}catch{e.target.checked=!state.enabled;state.enabled=!state.enabled}});
 $("screenCopyLink").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(displayUrl());message(root,"קישור המסך הועתק.")}catch{message(root,"לא ניתן להעתיק אוטומטית. סמן והעתק את הקישור שמוצג.")}});
 $("screenCopyCommand").addEventListener("click",async()=>{try{await navigator.clipboard.writeText($("screenSetupCommand").value);message(root,"פקודת ההתקנה הועתקה.")}catch{message(root,"לא ניתן להעתיק אוטומטית. סמן והעתק את הפקודה.")}});
 $("screenSendError").addEventListener("click",async()=>{const value=$("screenErrorInput").value.trim();if(!value){message(root,"יש להדביק תחילה את הודעת השגיאה.",true);return}try{await api("/api/admin/screen-config",{method:"POST",body:JSON.stringify({error:value})});$("screenErrorInput").value="";await load();message(root,"השגיאה נשלחה ונשמרה לבדיקה.")}catch(e){message(root,"שליחת השגיאה נכשלה: "+e.message,true)}});\n $("screenRefresh").addEventListener("click",load);
 return {load};
}
window.HershkopAdminScreen={create};
})();
