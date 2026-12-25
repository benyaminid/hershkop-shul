/* First-visit welcome and notification permission flow for Hershkop-Shul. */
(function(){
  "use strict";
  var hash=window.location.hash||"";
  if(hash!==""&&hash!=="#home")return;
  // Show the prompt only while notification permission has not been granted.
  if("Notification" in window && Notification.permission==="granted" && !isRunningAsInstalledApp())return;

  var styleText=
    "#hs-welcome,#hs-welcome *{box-sizing:border-box}" +
    "#hs-welcome{position:fixed;inset:0;z-index:2200;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(3,7,18,.82);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);direction:rtl;font-family:Heebo,'Segoe UI',Arial,sans-serif;opacity:0;transition:opacity .28s ease}" +
    "#hs-welcome.show{opacity:1}" +
    "#hs-welcome .hs-w-card{position:relative;width:min(100%,490px);max-height:min(90dvh,760px);overflow-y:auto;padding:30px 25px 24px;text-align:center;color:#f8f5ec;background:radial-gradient(ellipse at top,#1c2b46 0%,#101a2d 55%,#0b1020 100%);border:1.5px solid rgba(243,213,138,.85);border-radius:25px;box-shadow:0 24px 70px rgba(0,0,0,.58),inset 0 0 28px rgba(243,213,138,.06);transform:translateY(18px) scale(.97);transition:transform .38s cubic-bezier(.2,1.15,.35,1)}" +
    "#hs-welcome.show .hs-w-card{transform:none}" +
    "#hs-welcome .hs-w-card:before{content:'';position:absolute;inset:8px;border:1px solid rgba(243,213,138,.22);border-radius:18px;pointer-events:none}" +
    "#hs-welcome .hs-w-emblem{position:relative;width:70px;height:70px;object-fit:contain;border-radius:50%;margin:0 auto 12px;filter:drop-shadow(0 5px 12px rgba(0,0,0,.5))}" +
    "#hs-welcome h2{position:relative;margin:0 0 16px;color:#f3d58a;font-size:clamp(1.3rem,5vw,1.7rem);font-weight:800;line-height:1.4}" +
    "#hs-welcome .hs-w-copy{position:relative;margin:0 auto 14px;max-width:440px;font-size:.96rem;line-height:1.65;font-weight:500;color:#f4f1e8;text-align:right}" +
    "#hs-welcome .hs-w-copy:last-of-type{margin-bottom:22px}" +
    "#hs-welcome .hs-w-actions{position:relative;display:flex;justify-content:center}" +
    "#hs-welcome .hs-w-primary{width:100%;max-width:340px;border:1px solid #2f75df;border-radius:14px;padding:14px 20px;background:linear-gradient(135deg,#3688f5,#1558bd);color:#fff;font:inherit;font-size:1.05rem;font-weight:800;cursor:pointer;box-shadow:0 7px 20px rgba(21,88,189,.38);transition:transform .15s,filter .15s}" +
    "#hs-welcome .hs-w-primary:active{transform:scale(.98);filter:brightness(.95)}" +
    "#hs-welcome .hs-w-primary:focus-visible{outline:3px solid #fff;outline-offset:4px}" +
    "#hs-welcome .hs-w-note{position:relative;margin:0 auto 20px;max-width:390px;color:#f4f1e8;font-size:1.05rem;line-height:1.85;font-weight:600}" +
    "#hs-welcome .hs-w-note-icon{position:relative;font-size:2rem;margin-bottom:8px}" +
    "@media(max-width:420px){#hs-welcome{padding:10px}#hs-welcome .hs-w-card{padding:25px 18px 20px;border-radius:21px}#hs-welcome .hs-w-copy{font-size:.92rem;line-height:1.58}}" +
    "@media(prefers-reduced-motion:reduce){#hs-welcome,#hs-welcome .hs-w-card{transition:none}}";
  var style=document.createElement("style");
  style.textContent=styleText;
  document.head.appendChild(style);

  var savedScrollY=0;
  var scrollIsLocked=false;
  var previousBodyStyles=null;
  var previousHtmlOverflow="";
  function lockBackgroundScroll(){
    if(scrollIsLocked)return;
    scrollIsLocked=true;
    savedScrollY=window.scrollY||window.pageYOffset||0;
    previousBodyStyles={position:document.body.style.position,top:document.body.style.top,left:document.body.style.left,right:document.body.style.right,width:document.body.style.width,overflow:document.body.style.overflow};
    previousHtmlOverflow=document.documentElement.style.overflow;
    document.documentElement.style.overflow="hidden";
    document.body.style.position="fixed";
    document.body.style.top=(-savedScrollY)+"px";
    document.body.style.left="0";
    document.body.style.right="0";
    document.body.style.width="100%";
    document.body.style.overflow="hidden";
  }
  function unlockBackgroundScroll(){
    if(!scrollIsLocked)return;
    scrollIsLocked=false;
    document.documentElement.style.overflow=previousHtmlOverflow;
    Object.keys(previousBodyStyles).forEach(function(key){document.body.style[key]=previousBodyStyles[key]});
    window.scrollTo(0,savedScrollY);
    previousBodyStyles=null;
  }
  function removeOverlay(overlay){
    overlay.classList.remove("show");
    setTimeout(function(){if(overlay.parentNode)overlay.parentNode.removeChild(overlay);unlockBackgroundScroll()},300);
  }
  function isRunningAsInstalledApp(){
    try{
      return (window.matchMedia && (
        window.matchMedia("(display-mode: standalone)").matches ||
        window.matchMedia("(display-mode: fullscreen)").matches ||
        window.matchMedia("(display-mode: minimal-ui)").matches
      )) || window.navigator.standalone===true;
    }catch(e){return window.navigator.standalone===true}
  }
  function showNotice(){
    // The app-specific reminder is relevant only in a regular browser, not inside the installed app.
    if(isRunningAsInstalledApp())return;
    var overlay=document.createElement("div");
    overlay.id="hs-welcome";
    overlay.setAttribute("role","dialog");
    overlay.setAttribute("aria-modal","true");
    overlay.setAttribute("aria-labelledby","hs-welcome-title");
    overlay.innerHTML='<div class="hs-w-card"><div class="hs-w-note-icon" aria-hidden="true">🔔</div><h2 id="hs-welcome-title">לתשומת לבכם</h2><p class="hs-w-note">למעוניינים בהורדת אפליקציית האתר - נדרש לאשר את קבלת ההתראות גם באפליקציה.</p><div class="hs-w-actions"><button type="button" class="hs-w-primary">הבנתי</button></div></div>';
    overlay.querySelector("button").addEventListener("click",function(){removeOverlay(overlay)});
    lockBackgroundScroll();
    document.body.appendChild(overlay);
    requestAnimationFrame(function(){requestAnimationFrame(function(){overlay.classList.add("show");overlay.querySelector("button").focus({preventScroll:true})})});
  }
  function registerInstalledApp(){
    var button=document.querySelector("#hs-welcome .hs-w-primary");
    if(button){button.disabled=true;button.textContent="רושם את המכשיר...";}
    var attempts=0;
    function run(){
      if(typeof window.HSRegisterDefaultPush==="function"){
        window.HSRegisterDefaultPush().then(function(result){
          var card=document.querySelector("#hs-welcome .hs-w-card");
          if(result&&result.identityLinked){
            if(card)card.innerHTML='<div class="hs-w-note-icon" aria-hidden="true">🔔</div><h2 id="hs-welcome-title">ההתראות הופעלו בהצלחה</h2><p class="hs-w-note">המכשיר נרשם להתראות ושויך לחשבון Google שלך. אפשר לקבל הודעות מערכת ועדכונים מהמנהלים.</p><div class="hs-w-actions"><button type="button" class="hs-w-primary">המשך לאתר</button></div>';
            var next=document.querySelector("#hs-welcome .hs-w-primary");
            if(next)next.addEventListener("click",function(){removeOverlay(document.getElementById("hs-welcome"))});
          }else{
            if(card)card.innerHTML='<div class="hs-w-note-icon" aria-hidden="true">🔔</div><h2 id="hs-welcome-title">המכשיר נרשם, אך לא שויך לחשבון</h2><p class="hs-w-note">ההתראות בדפדפן נרשמו בהצלחה. כדי לשייך את המכשיר לחשבון ולקבל הודעות אישיות, התחבר לחשבון Google שלך ולחץ על ניסיון לשיוך.</p><div class="hs-w-actions"><button type="button" class="hs-w-primary">ניסיון לשיוך לחשבון</button></div>';
            var retryLink=document.querySelector("#hs-welcome .hs-w-primary");
            if(retryLink)retryLink.addEventListener("click",function(){registerInstalledApp()});
          }
        }).catch(function(error){
          var card=document.querySelector("#hs-welcome .hs-w-card");
          if(card)card.innerHTML='<div class="hs-w-note-icon" aria-hidden="true">🔔</div><h2 id="hs-welcome-title">לא הושלם רישום ההתראות</h2><p class="hs-w-copy hs-w-error"></p><div class="hs-w-help" style="position:relative;text-align:right;margin:0 auto 20px;max-width:440px;color:#f4f1e8;font-size:.9rem;line-height:1.7"></div><div class="hs-w-actions"><button type="button" class="hs-w-primary">ניסיון חוזר</button></div>';
          var note=document.querySelector("#hs-welcome .hs-w-error");
          if(note)note.textContent=(error&&error.message)||"לא ניתן להשלים את הרישום כרגע.";
          var help=document.querySelector("#hs-welcome .hs-w-help");
          var steps=[];
          var code=error&&error.code||"";
          if(code==="PUSH_SERVICE_ERROR"){
            steps=["בדוק שיש חיבור אינטרנט פעיל. נסה לעבור בין Wi-Fi לגלישה סלולרית.","אם מופעלים VPN, חוסם פרסומות או DNS פרטי, כבה אותם זמנית ונסה שוב.","סגור את אפליקציית האתר ואת Chrome לחלוטין, פתח מחדש ונסה שוב.","עדכן את Chrome לגרסה האחרונה והפעל מחדש את המכשיר.","אם הבעיה נמשכת, נסה שוב מאוחר יותר או פתח את האתר בפרופיל Chrome אחר."];
          }else if(code==="PUSH_push_config".toUpperCase()||code==="PUSH_PUSH_CONFIG_SERVER"){
            steps=["בדוק את החיבור לאינטרנט ונסה שוב.","רענן את האתר. אם התקלה חוזרת, המתן כמה דקות ונסה שוב.","אם גם לאחר מכן לא ניתן לקבל את הגדרות ההתראות, פנה למנהל האתר."];
          }else if(code==="PUSH_SERVICE_WORKER"){
            steps=["סגור את אפליקציית האתר לחלוטין ופתח אותה מחדש.","ודא שיש חיבור אינטרנט, רענן את האתר ונסה שוב.","אם התקלה חוזרת, עדכן את Chrome והפעל מחדש את המכשיר."];
          }else if(code==="PUSH_SITE_REGISTRATION"){
            steps=["בדוק את החיבור לאינטרנט ונסה שוב.","סגור ופתח מחדש את אפליקציית האתר, ואז לחץ על ניסיון חוזר.","אם התקלה חוזרת, פנה למנהל האתר וציין שהדפדפן יצר מנוי אך השרת לא שמר אותו."];
          }else{
            steps=["בדוק את החיבור לאינטרנט ונסה שוב.","סגור ופתח מחדש את אפליקציית האתר.","אם התקלה חוזרת, עדכן את Chrome והפעל מחדש את המכשיר. לאחר מכן נסה שוב."];
          }
          if(help){
            var title=document.createElement("strong");title.textContent="מה אפשר לעשות?";help.appendChild(title);
            var list=document.createElement("ol");list.style.paddingRight="22px";list.style.margin="6px 0 0";
            steps.forEach(function(step){var li=document.createElement("li");li.textContent=step;list.appendChild(li)});
            help.appendChild(list);
          }
          var retry=document.querySelector("#hs-welcome .hs-w-primary");
          if(retry)retry.addEventListener("click",function(){registerInstalledApp()});
        });
        return;
      }
      attempts++;
      if(attempts<30){setTimeout(run,150);}
      else{
        var card=document.querySelector("#hs-welcome .hs-w-card");
        if(card)card.innerHTML='<div class="hs-w-note-icon" aria-hidden="true">🔔</div><h2 id="hs-welcome-title">ההתראות לא זמינות כרגע</h2><p class="hs-w-note">רענן את האפליקציה ונסה שוב.</p><div class="hs-w-actions"><button type="button" class="hs-w-primary">הבנתי</button></div>';
        var close=document.querySelector("#hs-welcome .hs-w-primary");
        if(close)close.addEventListener("click",function(){removeOverlay(document.getElementById("hs-welcome"))});
      }
    }
    run();
  }
  function show(fromInstallButton){
    if(document.getElementById("hs-welcome"))return;
    if("Notification" in window && Notification.permission==="granted" && !isRunningAsInstalledApp())return;
    var blocked=("Notification" in window && Notification.permission==="denied");
    var overlay=document.createElement("div");
    overlay.id="hs-welcome";
    overlay.setAttribute("role","dialog");
    overlay.setAttribute("aria-modal","true");
    overlay.setAttribute("aria-labelledby","hs-welcome-title");
    overlay.innerHTML=blocked
      ? '<div class="hs-w-card"><img class="hs-w-emblem" src="./img/Hershkop-shul_Icon.jpg" alt="הרשקופ שול"><h2 id="hs-welcome-title"' + (fromInstallButton ? ' style="font-size:clamp(.62rem,3.2vw,.78rem);white-space:nowrap;letter-spacing:-.03em"' : '') + '>' + (fromInstallButton ? 'יש להפעיל את ההתראות לצורך הורדת האפליקציה.' : 'ההתראות חסומות בדפדפן') + '</h2><p class="hs-w-copy">' + (isRunningAsInstalledApp() ? 'כדי לקבל עדכונים והודעות מהאתר, יש למחוק את האפליקציה ולאפס את הרשאת ההתראות באתר על ידי לחיצה על סימון ההגדרות שליד כתובת האתר &gt; "הרשאות" &gt; "איפוס הרשאות".<br>לאחר השינוי רענן את האתר ואשר את ההתראות.' : 'כדי לקבל עדכונים והודעות מהאתר, יש לאפס את הרשאת ההתראות על ידי לחיצה על סימון ההגדרות שליד כתובת האתר &gt; "הרשאות" &gt; "איפוס הרשאות".<br>לאחר השינוי רענן את האתר ואשר את ההתראות.') + '</p><p class="hs-w-copy" style="margin-top:22px">לתשומת לבכם: למעט הודעות מנהלים, ההתראות כבויות בברירת מחדל וניתן להפעילם בחלון ההתראות.</p><div class="hs-w-actions"><button type="button" class="hs-w-primary">הבנתי</button></div></div>'
      : '<div class="hs-w-card">' +
      '<img class="hs-w-emblem" src="./img/Hershkop-shul_Icon.jpg" alt="הרשקופ שול">' +
      '<h2 id="hs-welcome-title">ברוכים הבאים לאתר הקהילתי של הרשקופ שול</h2>' +
      '<p class="hs-w-copy">באתר זה ניתן לבצע רכישות משחקים, להתעדכן אודות ההגרלות, הפעילויות וימי ההולדת הקהילתיים.<br>באזור האישי ניתן לעדכן את פרטי המשפחה ולצפות בתרומות וההתחייבויות האישיים מול קופת הקהילה.</p>' +
      '<p class="hs-w-copy">בחלון הבא יש לאשר את קבלת ההתראות לצורך אישורי עליה לתורה לפני ימי הולדת ואזכרות שיישלחו מטעם הגבאי וכן לצורך עדכונים אודות הגרלות, מוצרים, עלונים ומודעות חדשות אותן ניתן להגדיר פרטנית באזור ההתראות (לא מוגדר בברירת מחדל).</p>' +
      '<div class="hs-w-actions"><button type="button" class="hs-w-primary">המשך לאישור ההתראות</button></div>' +
      '</div>';
    var button=overlay.querySelector("button");
    button.addEventListener("click",function(){
      if(blocked){removeOverlay(overlay);return;}
      button.disabled=true;
      button.textContent="ממתין לאישור...";
      if(!("Notification" in window)){
        removeOverlay(overlay);
        showNotice();
        return;
      }
      if(Notification.permission==="granted"){
        if(isRunningAsInstalledApp()){
          registerInstalledApp();
        }else{
          removeOverlay(overlay);
          showNotice();
        }
        return;
      }
      if(Notification.permission==="denied"){
        removeOverlay(overlay);
        setTimeout(show,320);
        return;
      }
      Notification.requestPermission().then(function(permission){
        if(permission==="granted" && isRunningAsInstalledApp()){
          registerInstalledApp();
          return;
        }
        removeOverlay(overlay);
        if(permission==="granted")setTimeout(showNotice,320);
        else if(permission==="denied")setTimeout(show,320);
      }).catch(function(){
        removeOverlay(overlay);
      });
    });
    lockBackgroundScroll();
    document.body.appendChild(overlay);
    requestAnimationFrame(function(){requestAnimationFrame(function(){overlay.classList.add("show");button.focus({preventScroll:true})})});
  }
  window.HSShowNotificationPrompt=show;
  function start(){
    if(isRunningAsInstalledApp() && "Notification" in window && Notification.permission==="granted" && navigator.serviceWorker){
      navigator.serviceWorker.ready.then(function(reg){return reg.pushManager.getSubscription()}).then(function(sub){if(!sub)show()}).catch(show);
      return;
    }
    show();
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});
  else start();
})();