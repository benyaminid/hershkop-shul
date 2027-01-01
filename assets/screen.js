(function(){
"use strict";
const image=document.getElementById("poster"),documentFrame=document.getElementById("document"),message=document.getElementById("message"),status=document.getElementById("status");
const report=document.getElementById("report"),errorText=document.getElementById("errorText"),reportStatus=document.getElementById("reportStatus");
const key=new URLSearchParams(location.hash.slice(1)).get("key")||"";
document.getElementById("exitScreen").addEventListener("click",()=>{if(confirm("לצאת מתצוגת מסך שבת ולחזור לשולחן העבודה?")){location.href="hershkop-exit://close"}});
let lastSource="";
let observedRefreshAt=null;
let currentDisplay={name:"",type:"",state:"מתחבר",detail:"",loadedAt:0};
function reportDisplay(state,detail=""){
 currentDisplay={...currentDisplay,state,detail,loadedAt:Date.now()};
 heartbeat();
}
function say(text){reportDisplay("הודעה",text);message.textContent=text;message.style.display="block";image.style.display="none";documentFrame.style.display="none";report.style.display=key?"block":"none"}
function show(src,name="תמונה"){if(!src)return;if(src!==lastSource){image.onload=()=>reportDisplay("מוצג","התמונה נטענה בהצלחה");image.onerror=()=>reportDisplay("שגיאה","לא ניתן לטעון את התמונה");image.src=src;lastSource=src;currentDisplay.name=name;currentDisplay.type="תמונה";}documentFrame.style.display="none";image.style.display="block";message.style.display="none";report.style.display="none"}
function showPdf(src,name="מסמך PDF"){image.style.display="none";if(src!==lastSource){documentFrame.onload=()=>reportDisplay("מוצג","מסמך PDF נטען במסגרת התצוגה");documentFrame.onerror=()=>reportDisplay("שגיאה","טעינת מסמך PDF נכשלה");documentFrame.src=src;currentDisplay.name=name;currentDisplay.type="PDF";}documentFrame.style.display="block";message.style.display="none";report.style.display="none";lastSource=src;}
async function refresh(){
 if(!key){say("קישור המסך אינו תקין.");return}
 try{
  const configResponse=await fetch("/api/screen-config",{headers:{"X-Screen-Key":key},cache:"no-store"});
  if(!configResponse.ok)throw new Error("לא ניתן לאמת את המסך");
  const config=await configResponse.json();
  const refreshAt=Number(config.refreshAt)||0;
  if(observedRefreshAt===null)observedRefreshAt=refreshAt;
  else if(refreshAt>observedRefreshAt){location.reload();return;}
  if(config.enabled!==true){say("תצוגת מסך שבת מושבתת בממשק הניהול.");status.textContent="מחובר";return}
  if(config.media&&typeof config.media.url==="string"){if(config.media.type==="application/pdf")showPdf(config.media.url,config.media.name||"מסמך PDF");else show(config.media.url,config.media.name||"תמונה");status.textContent="עודכן";return}
  if(config.defaultMedia?.url)show(config.defaultMedia.url,config.defaultMedia.name||"תמונת ברירת מחדל");else say("לא הועלה קובץ להצגה ולא הוגדרה תמונת ברירת מחדל.");
  status.textContent="עודכן";
 }catch(error){status.textContent="ממתין לחיבור";if(!lastSource)say("אין כרגע חיבור לאתר. המסך ינסה להתחבר מחדש.")}
}
async function heartbeat(){if(!key)return;try{const response=await fetch("/api/screen-heartbeat",{method:"POST",headers:{"Content-Type":"application/json","X-Screen-Key":key},body:JSON.stringify({display:currentDisplay}),cache:"no-store"});if(response.ok)status.textContent="מחובר"}catch{}}
document.getElementById("sendError").addEventListener("click",async()=>{
 const value=errorText.value.trim();if(!value){reportStatus.textContent=" יש להדביק את הודעת השגיאה.";return}
 const button=document.getElementById("sendError");button.disabled=true;reportStatus.textContent=" שולח...";
 try{const response=await fetch("/api/screen-error",{method:"POST",headers:{"Content-Type":"application/json","X-Screen-Key":key},body:JSON.stringify({error:value}),cache:"no-store"});const result=await response.json();if(!response.ok)throw new Error(result.error||"שליחה נכשלה");reportStatus.textContent=" השגיאה נשלחה ונשמרה.";errorText.value=""}
 catch(error){reportStatus.textContent=" לא ניתן לשלוח: "+error.message}
 finally{button.disabled=false}
});
refresh();heartbeat();setInterval(refresh,5000);setInterval(heartbeat,60000);window.addEventListener("online",refresh);
})();