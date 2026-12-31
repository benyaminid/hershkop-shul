(function(){
"use strict";
const image=document.getElementById("poster"),documentFrame=document.getElementById("document"),message=document.getElementById("message"),status=document.getElementById("status");
const report=document.getElementById("report"),errorText=document.getElementById("errorText"),reportStatus=document.getElementById("reportStatus");
const key=new URLSearchParams(location.hash.slice(1)).get("key")||"";
document.getElementById("exitScreen").addEventListener("click",()=>{if(confirm("לצאת מתצוגת מסך שבת ולחזור לשולחן העבודה?")){location.href="hershkop-exit://close"}});
let lastSource="";
function say(text){message.textContent=text;message.style.display="block";image.style.display="none";documentFrame.style.display="none";report.style.display=key?"block":"none"}
function show(src){if(!src)return;if(src!==lastSource){image.src=src;lastSource=src}documentFrame.style.display="none";image.style.display="block";message.style.display="none";report.style.display="none"}
function showPdf(src){image.style.display="none";if(src!==lastSource)documentFrame.src=src;documentFrame.style.display="block";message.style.display="none";report.style.display="none";lastSource=src}
async function refresh(){
 if(!key){say("קישור המסך אינו תקין.");return}
 try{
  const configResponse=await fetch("/api/screen-config",{headers:{"X-Screen-Key":key},cache:"no-store"});
  if(!configResponse.ok)throw new Error("לא ניתן לאמת את המסך");
  const config=await configResponse.json();
  if(config.enabled!==true){say("תצוגת מסך שבת מושבתת בממשק הניהול.");status.textContent="מחובר";return}
  if(config.media&&typeof config.media.url==="string"){if(config.media.type==="application/pdf")showPdf(config.media.url);else show(config.media.url);status.textContent="עודכן";return}
  const bannerResponse=await fetch("/api/banners",{cache:"no-store"});
  if(!bannerResponse.ok)throw new Error("לא ניתן לטעון את המודעות");
  const data=await bannerResponse.json();
  const banners=(Array.isArray(data.banners)?data.banners:[]).filter(b=>b&&b.type==="image"&&typeof b.src==="string");
  banners.sort((a,b)=>(Number(b.publishedAt)||0)-(Number(a.publishedAt)||0)||String(b.date||"").localeCompare(String(a.date||"")));
  if(banners[0])show(banners[0].src);else if(config.defaultMedia?.url)show(config.defaultMedia.url);else say("עדיין לא הועלתה מודעה ולא הוגדרה תמונת ברירת מחדל.");
  status.textContent="עודכן";
 }catch(error){status.textContent="ממתין לחיבור";if(!lastSource)say("אין כרגע חיבור לאתר. המסך ינסה להתחבר מחדש.")}
}
async function heartbeat(){if(!key)return;try{const response=await fetch("/api/screen-heartbeat",{method:"POST",headers:{"X-Screen-Key":key},cache:"no-store"});if(response.ok)status.textContent="מחובר"}catch{}}
document.getElementById("sendError").addEventListener("click",async()=>{
 const value=errorText.value.trim();if(!value){reportStatus.textContent=" יש להדביק את הודעת השגיאה.";return}
 const button=document.getElementById("sendError");button.disabled=true;reportStatus.textContent=" שולח...";
 try{const response=await fetch("/api/screen-error",{method:"POST",headers:{"Content-Type":"application/json","X-Screen-Key":key},body:JSON.stringify({error:value}),cache:"no-store"});const result=await response.json();if(!response.ok)throw new Error(result.error||"שליחה נכשלה");reportStatus.textContent=" השגיאה נשלחה ונשמרה.";errorText.value=""}
 catch(error){reportStatus.textContent=" לא ניתן לשלוח: "+error.message}
 finally{button.disabled=false}
});
refresh();heartbeat();setInterval(refresh,30000);setInterval(heartbeat,60000);window.addEventListener("online",refresh);
})();