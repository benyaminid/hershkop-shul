/* Shared loading and navigation lifecycle for standalone Hershkop-Shul pages. */
(function(){
  "use strict";
  function finishLoading(){document.documentElement.classList.remove("app-loading");}
  function showErrorDetails(reason,source){
    var detail=reason&&reason.message?reason.message:String(reason||"לא נמסר פירוט");
    if(detail==="Script error."||detail==="[object Event]")detail="הדפדפן לא מסר פירוט נוסף. בדוק חיבור לאינטרנט ונסה שוב.";
    var box=document.getElementById("hs-error-details");
    if(!box){
      box=document.createElement("div");box.id="hs-error-details";box.setAttribute("role","alert");box.setAttribute("aria-live","assertive");
      box.style.cssText="position:fixed;z-index:100000;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));max-width:680px;margin:auto;padding:13px 15px;border:1px solid #a94e4e;border-radius:12px;background:#351d27;color:#fff;box-shadow:0 8px 28px #0008;font:600 14px/1.6 Heebo,Arial,sans-serif;direction:rtl;text-align:right";
      document.body.appendChild(box);
    }
    box.textContent="אירעה שגיאה"+(source?" ("+source+")":"")+": "+detail;
    var close=document.createElement("button");close.type="button";close.textContent="סגירה";close.style.cssText="display:block;margin-top:8px;padding:4px 12px;border:1px solid #d7a4a4;border-radius:7px;background:#512b36;color:#fff;font:inherit";
    close.addEventListener("click",function(){box.remove()});box.appendChild(close);
  }
  window.HSShowError=showErrorDetails;
  window.addEventListener("error",function(event){showErrorDetails(event.error||event.message,"שגיאת מערכת")});
  window.addEventListener("unhandledrejection",function(event){showErrorDetails(event.reason,"פעולה שלא הושלמה")});
  if(!(document.getElementById("app-loader")&&document.getElementById("home"))){
    if(document.readyState==="complete")finishLoading();
    else window.addEventListener("load",finishLoading,{once:true});
  }
  (function(){
  "use strict";
  var header=document.querySelector(".site-header");
  if(!header)return;
  var burger=header.querySelector(".site-burger");
  var backdrop=document.querySelector(".site-menu-backdrop");
  if(!burger)return;
  function setOpen(open){
    header.classList.toggle("open",open);
    if(backdrop)backdrop.classList.toggle("show",open);
    document.documentElement.classList.toggle("site-menu-open",open);
    burger.setAttribute("aria-expanded",open?"true":"false");
    burger.setAttribute("aria-label",open?"סגירת תפריט":"פתיחת תפריט");
    burger.textContent=open?"×":"☰";
  }
  burger.addEventListener("click",function(){setOpen(!header.classList.contains("open"))});
  if(backdrop)backdrop.addEventListener("click",function(){setOpen(false)});
  header.querySelectorAll(".site-nav a").forEach(function(link){link.addEventListener("click",function(){setOpen(false)})});
  document.addEventListener("keydown",function(event){if(event.key==="Escape")setOpen(false)});
  window.addEventListener("pageshow",function(){setOpen(false)});
})();
})();
