/* First-visit welcome dialog for the Hershkop-Shul homepage. */
(function(){
  "use strict";
  var KEY="hs-welcome-seen-v1";
  var hash=window.location.hash||"";
  if(hash!==""&&hash!=="#home")return;
  try{if(localStorage.getItem(KEY)==="1")return}catch(e){}
  function show(){
    if(document.getElementById("hs-welcome"))return;
    var style=document.createElement("style");
    style.textContent=
      "#hs-welcome{position:fixed;inset:0;z-index:2100;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(3,7,18,.78);backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px);opacity:0;transition:opacity .3s ease;direction:rtl;font-family:Heebo,'Segoe UI',Arial,sans-serif}" +
      "#hs-welcome.show{opacity:1}#hs-welcome .hs-w-card{position:relative;width:min(100%,460px);padding:34px 26px 26px;text-align:center;color:#f8f5ec;background:radial-gradient(ellipse at top,#1c2b46 0%,#101a2d 52%,#0b1020 100%);border:1.5px solid rgba(243,213,138,.8);border-radius:25px;box-shadow:0 24px 70px rgba(0,0,0,.55),inset 0 0 28px rgba(243,213,138,.06);transform:translateY(18px) scale(.97);transition:transform .42s cubic-bezier(.2,1.25,.35,1)}" +
      "#hs-welcome.show .hs-w-card{transform:none}#hs-welcome .hs-w-card:before{content:'';position:absolute;inset:8px;border:1px solid rgba(243,213,138,.24);border-radius:18px;pointer-events:none}" +
      "#hs-welcome .hs-w-emblem{width:76px;height:76px;object-fit:contain;border-radius:50%;margin:0 auto 13px;filter:drop-shadow(0 5px 12px rgba(0,0,0,.5))}" +
      "#hs-welcome h2{position:relative;margin:0 0 18px;color:#f3d58a;font-size:clamp(1.35rem,5vw,1.75rem);font-weight:800;line-height:1.35}" +
      "#hs-welcome .hs-w-copy{position:relative;margin:0 auto 24px;max-width:370px;font-size:1.08rem;line-height:1.85;font-weight:500;color:#f4f1e8}" +
      "#hs-welcome .hs-w-close{position:relative;min-width:145px;border:1px solid #f3d58a;border-radius:999px;padding:11px 28px;background:linear-gradient(135deg,#f3d58a,#c9971c);color:#17130a;font:inherit;font-size:1rem;font-weight:800;cursor:pointer;box-shadow:0 5px 18px rgba(201,151,28,.22)}" +
      "#hs-welcome .hs-w-close:focus-visible{outline:3px solid #fff;outline-offset:4px}@media(prefers-reduced-motion:reduce){#hs-welcome,#hs-welcome .hs-w-card{transition:none}}";
    document.head.appendChild(style);
    var overlay=document.createElement("div");
    overlay.id="hs-welcome";
    overlay.setAttribute("role","dialog");
    overlay.setAttribute("aria-modal","true");
    overlay.setAttribute("aria-labelledby","hs-welcome-title");
    overlay.innerHTML='<div class="hs-w-card"><img class="hs-w-emblem" src="./img/Hershkop-shul_Icon.jpg" alt="הרשקופ שול"><h2 id="hs-welcome-title">ברוכים הבאים לאתר הקהילתי של קהילת הרשקופ שול</h2><p class="hs-w-copy">באתר זה ניתן לבצע רכישות משחקים באמצעות ההרשקלים, להתעדכן אודות אירועים, ימי הולדת, תרומות והתחייבויות.</p><button type="button" class="hs-w-close">כניסה לאתר</button></div>';
    function close(){
      try{localStorage.setItem(KEY,"1")}catch(e){}
      overlay.classList.remove("show");
      setTimeout(function(){if(overlay.parentNode)overlay.parentNode.removeChild(overlay)},320);
      document.removeEventListener("keydown",onKey);
    }
    function onKey(e){if(e.key==="Escape"||e.key==="Enter"&&e.target===overlay)close()}
    overlay.querySelector(".hs-w-close").addEventListener("click",close);
    overlay.addEventListener("click",function(e){if(e.target===overlay)close()});
    document.addEventListener("keydown",onKey);
    document.body.appendChild(overlay);
    requestAnimationFrame(function(){requestAnimationFrame(function(){overlay.classList.add("show");overlay.querySelector("button").focus({preventScroll:true})})});
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",show,{once:true});
  else show();
})();