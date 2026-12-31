/*
 * Push notifications UI: a "🔔 התראות" button on the home page (under the rules button) that opens a settings dialog. 
 * Loaded dynamically from popup.js. Per category: on/off, and "immediately" or "once a day at a chosen hour".
 * Server side: functions/api/push/*.js and functions/_lib/push.js. The service worker (sw.js) shows the notifications.
 */
(function(){
  if(window.__hsPush)return;
  window.__hsPush=1;
  var CATS=[
    {k:'lottery',l1:'הגרלת',l2:'אבות ובנים'},
    {k:'products',l1:'מוצרים',l2:'חדשים'},
    {k:'bulletin',l1:'פרסום',l2:'עלון חדש'},
    {k:'news',l1:'פרסומים',l2:'ומודעות'}
  ];
  var HOUR_MIN=5,HOUR_MAX=23,ITEM=40;
  var supported=('serviceWorker' in navigator)&&('PushManager' in window)&&('Notification' in window);
  var isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);

  var css=''
  +'#hs-push,#hs-push *{box-sizing:border-box}'
  +'#hs-push{position:fixed;inset:0;z-index:2100;display:flex;align-items:center;justify-content:center;padding:8px;overflow-y:auto;overscroll-behavior:contain;background:rgba(3,6,14,.84);-webkit-backdrop-filter:blur(9px) saturate(1.15);backdrop-filter:blur(9px) saturate(1.15);direction:rtl;font-family:"Heebo","Segoe UI",Arial,sans-serif;color:#f4f5f8}'
  +'#hs-push .pc{position:relative;margin:auto;width:100%;max-width:430px;max-height:calc(100dvh - 20px);overflow-y:auto;overscroll-behavior:contain;background:linear-gradient(155deg,#1b263b 0%,#111827 58%,#0b1020 100%);color:#f4f5f8;border:1px solid rgba(243,213,138,.48);border-radius:19px;padding:10px 11px 8px;box-shadow:0 28px 80px rgba(0,0,0,.65),inset 0 1px 0 rgba(255,255,255,.07)}'
  +'#hs-push .pc:before{content:"";position:absolute;top:0;right:12%;left:12%;height:2px;background:linear-gradient(90deg,transparent,#f3d58a,#c9971c,transparent);opacity:.9}'
  +'#hs-push .hd{text-align:center;margin:0 0 6px;padding:0 28px 5px;border-bottom:1px solid rgba(243,213,138,.2)}'
  +'#hs-push .hd h2{margin:0 0 5px;font-size:1.32rem;font-weight:800;line-height:1.25;color:#f3d58a;text-shadow:0 2px 12px rgba(217,170,72,.16)}'
  +'#hs-push p.sub{margin:0;font-size:.84rem;color:#c0c7d4;line-height:1.4}'
  +'#hs-push .current-status{margin:0 0 4px;font-size:.82rem;font-weight:800;line-height:1.35}'
  +'#hs-push .xbtn{position:absolute;top:10px;left:10px;z-index:2;width:30px;height:30px;min-height:30px;padding:0;border-radius:11px;border:1px solid rgba(243,213,138,.35);background:rgba(255,255,255,.06);color:#f3d58a;font-size:1.35rem;line-height:1;display:flex;align-items:center;justify-content:center;box-shadow:none}'
  +'#hs-push .row{background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.11);border-radius:13px;padding:7px 10px;margin:0 0 3px;transition:border-color .2s,background .2s,box-shadow .2s}'
  +'#hs-push .row.on{border-color:rgba(217,170,72,.75);background:linear-gradient(110deg,rgba(201,151,28,.13),rgba(255,255,255,.045));box-shadow:inset 0 0 0 1px rgba(217,170,72,.08)}'
  +'#hs-push label.ck{display:flex;align-items:center;justify-content:flex-start;gap:9px;font-weight:800;font-size:.96rem;color:#f4f5f8;cursor:pointer}'
  +'#hs-push input[type=checkbox]{width:18px;height:18px;accent-color:#d9aa48;flex:none;margin:0}'
  +'#hs-push .ct{display:block;text-align:right;white-space:normal;line-height:1.35}'
  +'#hs-push .opt{display:none;margin:3px 0 0;padding:3px 2px 0;border-top:0;font-size:.86rem;color:#d8deea}'
  +'#hs-push .row.on .opt{display:block}'
  +'#hs-push .opt label{display:flex;align-items:center;gap:8px;margin:3px 0;cursor:pointer}'
  +'#hs-push .opt label span{white-space:normal}'
  +'#hs-push .opt input[type=radio]{width:18px;height:18px;accent-color:#d9aa48;flex:none;margin:0}'
  +'#hs-push select.hr{display:none}'
  +'#hs-push .tp{display:flex;justify-content:center;width:100%;max-width:100%;margin:7px 0 2px;transition:opacity .2s,filter .2s}'
  +'#hs-push .tp.dis{opacity:.35;filter:grayscale(1)}'
  +'#hs-push .wbox{position:relative;flex:none;width:160px;max-width:100%;height:100px}'
  +'#hs-push .wheel{position:absolute;inset:0;overflow-y:auto;scroll-snap-type:y mandatory;border:1px solid rgba(243,213,138,.42);border-radius:14px;background:#0b1220;scrollbar-width:none;-ms-overflow-style:none;overscroll-behavior:contain}'
  +'#hs-push .wheel::-webkit-scrollbar{display:none}'
  +'#hs-push .wpad{height:32px}'
  +'#hs-push .it{height:32px;line-height:32px;scroll-snap-align:center;text-align:center;font-weight:600;font-size:1.05rem;color:#8993a5;cursor:pointer;direction:ltr;user-select:none;-webkit-user-select:none}'
  +'#hs-push .it.sel{color:#f3d58a;font-weight:800;font-size:1.25rem}'
  +'#hs-push .hl{position:absolute;left:6px;right:6px;top:40px;height:32px;border-top:1px solid #d9aa48;border-bottom:1px solid #d9aa48;background:rgba(201,151,28,.12);border-radius:8px;pointer-events:none}'
  +'#hs-push .tp.dis .wheel{pointer-events:none}'
  +'#hs-push .msg{min-height:1.2em;margin:5px 2px 0;padding:4px 8px;border-radius:11px;font-size:.9rem;text-align:center;color:#cbd5e1;line-height:1.55}'
  +'#hs-push .msg:not(:empty){background:rgba(255,255,255,.045)}'
  +'#hs-push .msg.err{color:#ffc0c0;background:rgba(160,35,50,.16);border:1px solid rgba(255,120,130,.22)}'
  +'#hs-push .btns{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:5px}'
  +'#hs-push button{font:inherit;font-weight:750;border-radius:11px;padding:7px 9px;cursor:pointer;border:1px solid rgba(243,213,138,.48);background:rgba(255,255,255,.055);color:#f3d58a;min-height:37px;transition:background .18s,border-color .18s,transform .18s}'
  +'#hs-push button:hover{background:rgba(243,213,138,.12);border-color:#f3d58a}'
  +'#hs-push button.pri{grid-column:1/-1;background:linear-gradient(110deg,#e2bd68,#b77d20);border-color:#d9aa48;color:#111827;font-size:1.05rem;box-shadow:0 7px 18px rgba(0,0,0,.24)}'
  +'#hs-push button.off{border-color:rgba(235,125,125,.42);color:#ffb6b6;background:rgba(160,35,50,.09)}'
  +'#hs-push button:active{transform:scale(.985)}'
  +'#hs-push button:disabled{opacity:.48;cursor:wait}'
  +'#hs-push .shab{margin:4px 0 0;padding-top:4px;border-top:1px solid rgba(243,213,138,.16);font-size:.74rem;color:#aeb8c8;text-align:center;white-space:normal;line-height:1.5}'
  +'#hs-push .shab strong{font-weight:800;color:#f3d58a}'
  +'#hs-push .state-legend{margin-top:6px;padding-top:6px;border-top:1px solid rgba(243,213,138,.22);display:grid;grid-template-columns:1fr 1fr;gap:4px 7px;font-size:.62rem;line-height:1.25;color:#c5ccda}'
  +'#hs-push .state-legend span{display:flex;align-items:center;gap:3px;min-width:0;white-space:nowrap}'
  +'#hs-push .state-legend b{font:900 .82rem/1 Arial,sans-serif;flex:none}'
  +'#hs-push .state-legend span:first-child b{font-size:1rem}'
  +'#hs-push .state-legend .green{color:#35c477}'
  +'#hs-push .state-legend .orange{color:#e3a72e}'
  +'#hs-push .state-legend .red{color:#f05a65}'
  +'#push-header-btn{width:42px;height:42px;min-width:42px;padding:0;display:inline-flex;align-items:center;justify-content:center;border:1px solid rgba(243,213,138,.42);border-radius:12px;background:rgba(255,255,255,.08);color:#f3d58a;font-size:1.25rem;line-height:1;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.2);transition:background .2s,border-color .2s}'
  +'#push-header-btn:hover{background:rgba(243,213,138,.14);border-color:#f3d58a}'
  +'#push-header-btn:focus-visible{outline:2px solid #f3d58a;outline-offset:3px}'
  +'#push-header-btn{position:relative}'
  +'#push-header-btn .hs-push-state{position:absolute;right:-4px;bottom:-4px;width:16px;height:16px;display:grid;place-items:center;border:2px solid #080a10;border-radius:50%;font:900 11px/1 Arial,sans-serif;color:#fff;background:#b42332}'
  +'#push-header-btn[data-push-ready=true] .hs-push-state{background:#159447}'
  +'#hs-google-header-btn{position:relative;width:42px;height:42px;min-width:42px;padding:0;display:inline-flex;align-items:center;justify-content:center;border:1px solid rgba(243,213,138,.42);border-radius:12px;background:rgba(255,255,255,.08);color:#fff;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.2);transition:background .2s,border-color .2s,transform .2s}'
  +'#hs-google-header-btn:hover{background:rgba(255,255,255,.14);border-color:#f3d58a;transform:translateY(-1px)}'
  +'#hs-google-header-btn svg{width:29px;height:29px;display:block;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))}'
  +'#hs-google-header-btn .hs-google-state{position:absolute;right:-4px;bottom:-4px;width:16px;height:16px;display:grid;place-items:center;border:2px solid #080a10;border-radius:50%;font:900 11px/1 Arial,sans-serif;color:#fff;background:#b42332}'
  +'#hs-google-header-btn[data-authenticated=true] .hs-google-state{background:#159447}'
  +'#hs-google-header-btn:focus-visible{outline:2px solid #8fc5ff;outline-offset:3px}'
  +'#hs-google-confirm{position:fixed;inset:0;z-index:2200;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(3,8,18,.78);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);direction:rtl;font-family:"Heebo","Segoe UI",Arial,sans-serif;color:#f3f6fc}'
  +'#hs-google-confirm .gc-card{position:relative;width:100%;max-width:340px;padding:25px 20px 18px;text-align:center;border:1px solid transparent;border-radius:20px;background:linear-gradient(155deg,#1b2c49,#0c172b) padding-box,linear-gradient(135deg,#8fc5ff,#3979ce 50%,#173d78) border-box;box-shadow:0 24px 70px rgba(0,0,0,.6),inset 0 1px rgba(255,255,255,.08)}'
  +'#hs-google-confirm .gc-icon{width:58px;height:58px;margin:0 auto 13px;display:grid;place-items:center;border-radius:17px;background:linear-gradient(145deg,#285a9d,#142d56);border:1px solid #6da9ed;color:#fff;font-size:1.8rem;box-shadow:0 7px 18px #0005}'
  +'#hs-google-confirm h2{margin:0 0 8px;color:#a9d1ff;font-size:1.25rem;font-weight:850}'
  +'#hs-google-confirm p{margin:0 0 18px;color:#c5d1e2;font-size:.95rem;line-height:1.55}'
  +'#hs-google-confirm .gc-actions{display:grid;grid-template-columns:1fr 1fr;gap:9px}'
  +'#hs-google-confirm button{min-height:43px;padding:9px 10px;border-radius:11px;font:800 .92rem Heebo,Arial,sans-serif;cursor:pointer}'
  +'#hs-google-confirm .gc-cancel{border:1px solid #52739c;background:#203755;color:#e5efff}'
  +'#hs-google-confirm .gc-disconnect{border:1px solid #b94e5a;background:linear-gradient(135deg,#a83c4a,#762b39);color:#fff}'
  +'#hs-google-confirm button:disabled{opacity:.55;cursor:wait}'
  +'#push-header-btn:focus-visible{outline:2px solid #f3d58a;outline-offset:3px}'
  +'@media(max-width:480px){#hs-push{padding:5px}#hs-push .pc{max-height:calc(100dvh - 10px);padding:11px 9px 8px;border-radius:17px}#hs-push .hd{margin-bottom:7px;padding-bottom:6px}#hs-push .hd h2{font-size:1.22rem}#hs-push .row{padding:7px 9px;margin-bottom:4px}#hs-push .btns{gap:6px}#hs-push button{padding:8px 7px;font-size:.88rem}}'
  +'#hs-push button.test{grid-column:1/-1}'
  +'#hs-push .btns #hs-help{grid-column:1/-1;width:100%;justify-self:stretch}'
  +'#hs-push .helpbox{display:none;margin-top:8px;padding:10px;background:rgba(255,255,255,.06);border:1px solid rgba(243,213,138,.3);border-radius:12px;font-size:.88rem;line-height:1.6;color:#e5e9f2;text-align:right}'
  +'#hs-push .helpbox.show{display:block;grid-column:1/-1;width:100%;min-width:0}'
  +'#hs-push .helpbox ol{margin:6px 0;padding-right:20px}'
  +'#hs-push .helpbox p{margin:4px 0}'
  +'@media(prefers-reduced-motion:reduce){#hs-push .row,#hs-push .tp,#hs-push button{transition:none}}';
  var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);

  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  function pad(h){return (h<10?'0':'')+h+':00'}
  function b64ToBytes(b){b=b.replace(/-/g,'+').replace(/_/g,'/');while(b.length%4)b+='=';var r=atob(b),o=new Uint8Array(r.length);for(var i=0;i<r.length;i++)o[i]=r.charCodeAt(i);return o}
  function post(path,body){return fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}).then(function(r){return r.json().catch(function(){return{}}).then(function(d){if(!r.ok)throw new Error(d.error||'שגיאה');return d})})}
  function getReg(){return Promise.race([navigator.serviceWorker.ready,new Promise(function(_,rej){setTimeout(function(){rej(new Error('האפליקציה עדיין לא מוכנה. נסו שוב בעוד רגע.'))},6000)})])}

  function reportPermission(registered){
    if(!window.Notification)return;
    try{
      var key='hs-push-device-id',id=localStorage.getItem(key);
      if(!id){id=crypto.randomUUID?crypto.randomUUID():('xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,function(c){var r=Math.random()*16|0;var v=c==='x'?r:(r&3|8);return v.toString(16)}));localStorage.setItem(key,id)}
      var permission=Notification.permission;
      var send=function(endpoint){
        fetch('/api/push/permission-status',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId:id,permission:permission,registered:registered===true,endpoint:endpoint||null})}).catch(function(){});
      };
      if(permission==='granted'&&supported&&navigator.serviceWorker){
        getReg().then(function(reg){return reg.pushManager.getSubscription()}).then(function(sub){send(sub&&sub.endpoint)}).catch(function(){send(null)});
      }else send(null);
    }catch(e){}
  }
  function openModal(){
    if(document.getElementById('hs-push'))return;
    reportPermission();
    var permissionRequest=supported&&Notification.permission!=='denied'?Notification.requestPermission():null;
    var items='';for(var h=HOUR_MIN;h<=HOUR_MAX;h++)items+='<div class="it" data-h="'+h+'">'+pad(h)+'</div>';
    var opts='';for(var h2=HOUR_MIN;h2<=HOUR_MAX;h2++)opts+='<option value="'+h2+'"'+(h2===8?' selected':'')+'>'+pad(h2)+'</option>';
    var rows=CATS.map(function(c){
      return '<div class="row" data-k="'+c.k+'"><label class="ck"><input type="checkbox" class="on"><span class="ct">'+esc(c.l1)+'<br>'+esc(c.l2)+'</span></label>'
        +'<div class="opt"><label><input type="radio" name="m-'+c.k+'" value="now" checked><span>מיד כשמתעדכן באתר</span></label>'
        +'<label><input type="radio" name="m-'+c.k+'" value="daily"><span>פעם ביום בשעה:</span></label>'
        +'<div class="tp dis"><div class="wbox"><div class="wheel"><div class="wpad"></div>'+items+'<div class="wpad"></div></div><div class="hl"></div></div>'
        +'<select class="hr" disabled>'+opts+'</select></div></div></div>';
    }).join('');
    var warn='';
    if(!supported)warn=isIOS?'כדי לקבל התראות באייפון: פתחו את האתר בספארי, לחצו על שיתוף ← "הוסף למסך הבית", ופתחו את האתר מהאייקון שנוסף במסך הבית (נדרש iOS 16.4 ומעלה).':'הדפדפן הזה אינו תומך בהתראות מהאתר.';
    else if(window.Notification&&Notification.permission==='denied')warn='הדפדפן מדווח כרגע שהרשאת ההתראות היא "חסומה". גם אם רק סגרת או התעלמת מבקשת האישור, ייתכן שהדפדפן שינה את מצב ההרשאה. כדי להציג שוב את בקשת האישור, צריך לאפס את הרשאת האתר בהגדרות הדפדפן.';
    var ov=document.createElement('div');
    ov.id='hs-push';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');
    ov.innerHTML='<div class="pc"><button type="button" class="xbtn" id="hs-x" aria-label="סגירה">&times;</button><div class="hd"><h2>🔔 התראות מהאתר</h2><p class="current-status" id="hs-current-status" aria-live="polite">בודק את מצב ההתראות...</p><p class="sub">בחרו על מה לקבל התראה, ומתי.</p></div>'+rows
      +'<div class="msg'+(warn?' err':'')+'">'+esc(warn)+'</div>'
      +'<div class="btns"><button type="button" class="test" id="hs-test">בדיקת התראות</button><button type="button" class="help" id="hs-help" aria-expanded="false" style="display:none">עזרה בהפעלת התראות</button><button type="button" class="pri" id="hs-save">שמירת העדפות</button></div><div class="helpbox" id="hs-helpbox" role="region" aria-label="עזרה בהפעלת התראות"></div><p class="shab"><strong>לא יישלחו הודעות בשבתות וחגים (לפי שעון ישראל)</strong></p><div class="state-legend" aria-label="הסבר סימוני מצב ההתראות"><span><b class="red">×</b> ההרשאה חסומה</span><span><b class="red">✓</b> הרשאה כללית מנוי לא פעיל</span><span><b class="orange">✓</b> הרשאה כללית אין קישור למשתמש</span><span><b class="green">✓</b> הרשאה פרטית מקושרת למשתמש</span></div></div>';
    document.body.appendChild(ov);
    var msg=ov.querySelector('.msg');
    var currentStatus=ov.querySelector('#hs-current-status');
    function showCurrentStatus(symbol,color,label){currentStatus.textContent=symbol+' '+label;currentStatus.style.color=color==='green'?'#35c477':color==='red'?'#f05a65':'#e3a72e'}
    function refreshCurrentStatus(){
      if(!supported||!window.Notification||!navigator.serviceWorker){showCurrentStatus('×','red','הדפדפן אינו תומך בהתראות');return}
      var permission=Notification.permission;
      if(permission==='denied'){showCurrentStatus('×','red','ההרשאה חסומה בדפדפן');return}
      if(permission!=='granted'){showCurrentStatus('-','orange','טרם ניתנה החלטה לגבי הרשאת הדפדפן');return}
      getReg().then(function(reg){return reg.pushManager.getSubscription()}).then(function(sub){
        if(!sub){showCurrentStatus('✓','red','הרשאת דפדפן מאושרת אך מנוי Push אינו פעיל');return}
        return post('/api/push/subscribe',{action:'get',endpoint:sub.endpoint}).then(function(status){
          if(status&&status.identityLinked)showCurrentStatus('✓','green','ההתראות פעילות והמכשיר מקושר למשתמש');
          else showCurrentStatus('✓','orange','ההתראות פעילות, אך המכשיר אינו מקושר למשתמש');
        }).catch(function(){showCurrentStatus('✓','orange','ההרשאה ניתנה, אך לא ניתן לבדוק כרגע את קישור המכשיר למשתמש')});
      }).catch(function(){showCurrentStatus('✓','red','לא ניתן לבדוק אם מנוי ההתראות פעיל')});
    }
    refreshCurrentStatus();
    function say(t,err){msg.textContent=t;msg.className='msg'+(err?' err':'')}
    function markSel(row,h){[].forEach.call(row.querySelectorAll('.it'),function(it){it.classList.toggle('sel',Number(it.getAttribute('data-h'))===h)})}
    function syncWheel(row){var sel=row.querySelector('.hr'),w=row.querySelector('.wheel'),h=parseInt(sel.value,10);w.scrollTop=(h-HOUR_MIN)*ITEM;markSel(row,h)}
    function refreshDaily(row){var daily=row.querySelector('input[type=radio][value="daily"]').checked,tp=row.querySelector('.tp');tp.classList.toggle('dis',!daily);row.querySelector('.hr').disabled=!daily;if(daily)setTimeout(function(){syncWheel(row)},0)}
    function refreshRow(row){row.classList.toggle('on',row.querySelector('.on').checked);refreshDaily(row)}
    [].forEach.call(ov.querySelectorAll('.row'),function(r){
      r.querySelector('.on').addEventListener('change',function(){refreshRow(r)});
      [].forEach.call(r.querySelectorAll('input[type=radio]'),function(rad){rad.addEventListener('change',function(){refreshDaily(r)})});
      var w=r.querySelector('.wheel'),timer=0;
      w.addEventListener('scroll',function(){clearTimeout(timer);timer=setTimeout(function(){var idx=Math.round(w.scrollTop/ITEM);idx=Math.max(0,Math.min(HOUR_MAX-HOUR_MIN,idx));var h=HOUR_MIN+idx;r.querySelector('.hr').value=String(h);markSel(r,h)},80)});
      [].forEach.call(r.querySelectorAll('.it'),function(it){it.addEventListener('click',function(){var h=Number(it.getAttribute('data-h'));w.scrollTo({top:(h-HOUR_MIN)*ITEM,behavior:'smooth'});r.querySelector('.hr').value=String(h);markSel(r,h)})});
      refreshRow(r);
    });
    function collect(){var prefs={};[].forEach.call(ov.querySelectorAll('.row'),function(r){var k=r.getAttribute('data-k'),mode=r.querySelector('input[type=radio]:checked');prefs[k]={on:r.querySelector('.on').checked,mode:mode?mode.value:'now',hour:parseInt(r.querySelector('.hr').value,10)}});return prefs}
    function apply(prefs){[].forEach.call(ov.querySelectorAll('.row'),function(r){var p=prefs[r.getAttribute('data-k')];if(!p)return;r.querySelector('.on').checked=!!p.on;var rad=r.querySelector('input[type=radio][value="'+(p.mode==='daily'?'daily':'now')+'"]');if(rad)rad.checked=true;if(p.hour)r.querySelector('.hr').value=String(p.hour);refreshRow(r)})}
    function autoRegisterCommunityUpdates(){
      if(!supported)return;
      if(!permissionRequest){if(Notification.permission==='denied')say('ההתראות חסומות בדפדפן. אפשר לאפשר אותן בהגדרות האתר ואז לפתוח שוב את החלון.',true);return}
      permissionRequest.then(function(perm){
        reportPermission();
        if(perm!=='granted'){if(perm==='denied')say('ההתראות נחסמו בדפדפן. אפשר לשנות זאת בהגדרות האתר ולפתוח שוב את החלון.',true);else say('לא ניתנה הרשאה להתראות. אפשר לפתוח שוב את החלון ולבחור "אפשר".',true);return}
        return getReg().then(function(reg){return reg.pushManager.getSubscription().then(function(sub){
          if(sub)return post('/api/push/subscribe',{action:'get',endpoint:sub.endpoint}).then(function(d){reportPermission(true);if(d&&d.prefs)apply(d.prefs);say('ההרשמה להתראות כבר פעילה.',false)});
          return fetch('/api/push/config',{cache:'no-store'}).then(function(res){return res.json().then(function(d){if(!res.ok||!d.publicKey)throw new Error(d.error||'ההתראות אינן זמינות כרגע');return d.publicKey})}).then(function(key){return reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64ToBytes(key)})}).then(function(sub){return post('/api/push/subscribe',{action:'set',endpoint:sub.endpoint,prefs:{lottery:{on:false,mode:'now',hour:8},products:{on:false,mode:'now',hour:8},bulletin:{on:false,mode:'now',hour:8},news:{on:false,mode:'now',hour:8}}})}).then(function(){reportPermission(true);apply({lottery:{on:false},products:{on:false},bulletin:{on:false},news:{on:false}});say('ההתראות הופעלו. נרשמת לקבלת הודעות מערכת ואימות עליות לתורה. פרסומים ומודעות כבויים כברירת מחדל.',false)});
        })});
      }).catch(function(e){say((e&&e.message)||'לא ניתן להשלים את ההרשמה להתראות כרגע.',true)});
    }
    function close(){if(ov.parentNode)ov.parentNode.removeChild(ov)}
    ov.addEventListener('click',function(e){if(e.target===ov)close()});
    ov.querySelector('#hs-x').addEventListener('click',close);
    var helpBtn=ov.querySelector('#hs-help'),helpBox=ov.querySelector('#hs-helpbox');
    helpBtn.addEventListener('click',function(){
      var ua=navigator.userAgent||'',android=/android/i.test(ua),ios=isIOS,standalone=!!(navigator.standalone||(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches)),html='';
      if(android){if(standalone)html='<p><strong>האפליקציה מותקנת באנדרואיד:</strong></p><ol><li>לחצו לחיצה ארוכה על סמל הרשקופ-שול במסך הבית.</li><li>בחרו "פרטי אפליקציה" ואז "התראות", והפעילו אותן.</li><li>אם עדיין כתוב שההרשאה חסומה: פתחו Chrome ← ⋮ ← הגדרות ← הגדרות אתרים ← התראות.</li><li>מצאו את hershkop-shul.pages.dev, הסירו את החסימה או אפסו את ההרשאה.</li><li>חזרו לאפליקציה ולחצו "בדיקת התראות", ואז בחרו "אפשר".</li></ol>';else html='<p><strong>אנדרואיד, פתיחה דרך Chrome:</strong></p><ol><li>לחצו על סמל ההגדרות של האתר ליד שורת הכתובת, או על ⋮ ← הגדרות ← הגדרות אתרים ← התראות.</li><li>מצאו את hershkop-shul.pages.dev והסירו חסימה או אפסו את ההרשאה.</li><li>חזרו לאתר ולחצו "בדיקת התראות", ואז בחרו "אפשר".</li></ol><p>אם האפליקציה כבר מותקנת, בדקו גם בפרטי האפליקציה ← התראות שהן מופעלות.</p>'}
      else if(ios)html='<p><strong>הפעלת התראות באייפון או באייפד</strong></p><ol><li><strong>פתחו את האתר ב-Safari.</strong> אם אתם משתמשים בדפדפן אחר, העתיקו את כתובת האתר ופתחו אותה ב-Safari.</li><li>לחצו על כפתור <strong>שיתוף</strong> (ריבוע עם חץ כלפי מעלה).</li><li>גללו בתפריט ובחרו <strong>הוסף למסך הבית</strong>. אם האפשרות לא מופיעה, גללו לתחתית התפריט ובדקו את אפשרויות העריכה.</li><li>אשרו את ההוספה. חזרו למסך הבית ופתחו את <strong>הרשקופ-שול</strong> מהסמל החדש. חשוב: ההתראות באייפון פועלות רק כשפותחים את האתר מהסמל שנוסף למסך הבית, ולא מתוך לשונית Safari.</li><li>בתוך האתר פתחו את <strong>התראות מהאתר</strong>. אם מופיעה בקשת אישור של iOS, בחרו <strong>אפשר</strong>.</li><li>לחצו על <strong>בדיקת התראות</strong> כדי לוודא שההפעלה הצליחה.</li></ol><p><strong>אם לא מופיעה בקשת אישור:</strong> פתחו בהגדרות המכשיר את "עדכונים" (או "התראות"), חפשו את "הרשקופ-שול" והפעילו "אפשר עדכונים" אם היא מופיעה. לאחר מכן חזרו לאתר ובצעו בדיקה נוספת.</p><p>נדרש iOS או iPadOS בגרסה 16.4 ומעלה.</p>';
      else html='<p><strong>מחשב:</strong></p><ol><li>לחצו על סמל המנעול או הגדרות האתר שליד שורת הכתובת.</li><li>פתחו הרשאות אתר ← התראות.</li><li>שנו את ההרשאה ל"איפוס" או "שאל", או הסירו את החסימה.</li><li>רעננו את האתר, לחצו "בדיקת התראות" ובחרו "אפשר".</li></ol>';
      if(window.Notification&&Notification.permission==='denied')html+='<p><strong>שימו לב:</strong> כשהדפדפן מדווח שההרשאה חסומה, האתר לא יכול לפתוח מחדש את חלון האישור. צריך לשנות את ההרשאה בהגדרות המכשיר או הדפדפן.</p>';
      helpBox.innerHTML=html;helpBox.classList.toggle('show');if(helpBox.classList.contains('show'))helpBtn.insertAdjacentElement('afterend',helpBox);helpBtn.setAttribute('aria-expanded',helpBox.classList.contains('show')?'true':'false');
    });
    autoRegisterCommunityUpdates();
    var test=ov.querySelector('#hs-test');
    test.addEventListener('click',function(){
      if(!supported){say(warn||'הדפדפן הזה אינו תומך בהתראות מהאתר.',true);helpBtn.style.display='block';return}
      test.disabled=true;say('בודק הרשאות ושולח התראת בדיקה...');
      Notification.requestPermission().then(function(perm){reportPermission();reportPermission();if(perm!=='granted'){if(perm==='denied')throw new Error('הדפדפן לא מאפשר לאתר להציג כרגע את חלון האישור. צריך לאפס את הרשאת האתר בהגדרות Chrome: הגדרות האתר ← התראות ← איפוס/מחיקת ההרשאה. לאחר מכן חזור לאתר ולחץ שוב על בדיקת התראות.');throw new Error('לא ניתנה הרשאה להתראות. אפשר ללחוץ שוב ולבחור "אפשר".')}return getReg()}).then(function(reg){return reg.showNotification('בדיקת התראות',{body:'ההתראות באתר הרשקופ-שול פועלות בהצלחה.',tag:'hs-push-test',renotify:true,dir:'rtl',lang:'he',vibrate:[500,200,500,200,500],data:{url:'/'}}).then(function(){return reg}).then(function(){return reg})}).then(function(reg){
        if(typeof reg.getNotifications!=='function'){
          say('הדפדפן קיבל את בקשת ההתראה, אך אינו מאפשר לאמת את הצגתה.',false);
          helpBtn.style.display='block';
          return;
        }
        return reg.getNotifications({tag:'hs-push-test'}).then(function(list){
          if(list&&list.length){
            say('הצלחה: הדפדפן אישר שההתראה נוצרה ונמצאת במרכז ההתראות. אין אפשרות לוודא שהיא נראתה על המסך.',false);
            helpBtn.style.display='none';
          }else{
            say('ההתראה נשלחה, אך הדפדפן לא אישר שהיא עדיין רשומה. ייתכן שהמכשיר או מערכת ההפעלה הסתירו אותה.',true);
            helpBtn.style.display='block';
          }
        }).catch(function(){
          say('הדפדפן קיבל את בקשת ההתראה, אך לא הצלחנו לאמת את רישומה.',false);
          helpBtn.style.display='block';
        });
      }).catch(function(e){
        say((e&&e.message)||'לא ניתן לשלוח התראת בדיקה כרגע.',true);
        helpBtn.style.display='block';
      }).then(function(){test.disabled=false});
    });
    var save=ov.querySelector('#hs-save');
    save.addEventListener('click',function(){
      if(!supported){say(warn,true);return}
      var prefs=collect();save.disabled=true;say('שומר...');
      Notification.requestPermission().then(function(perm){if(perm!=='granted')throw new Error(perm==='denied'?'הדפדפן לא מאפשר להציג את חלון האישור. אפס את הרשאת האתר בהגדרות Chrome (הגדרות האתר ← התראות ← איפוס/מחיקה), ואז נסה שוב.':'לא ניתנה הרשאה להתראות.');return getReg()}).then(function(reg){return reg.pushManager.getSubscription().then(function(sub){if(sub)return sub;return fetch('/api/push/config',{cache:'no-store'}).then(function(r){return r.json().then(function(d){if(!r.ok||!d.publicKey)throw new Error(d.error||'ההתראות אינן זמינות כרגע');return d.publicKey})}).then(function(key){return reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64ToBytes(key)})})})}).then(function(sub){return post('/api/push/subscribe',{action:'set',endpoint:sub.endpoint,prefs:prefs})}).then(function(){reportPermission(true);close()}).catch(function(e){say((e&&e.message)||'לא ניתן להפעיל התראות כרגע.',true)}).then(function(){save.disabled=false});
    });

  }

  // Automatically refresh browser permission identity and link an existing Push subscription
  // after Google login. This also reports permission when no Push subscription exists.
  function linkExistingSubscription(){
    if(!supported||Notification.permission!=='granted'||!navigator.serviceWorker)return;
    // Always report permission first: the server can resolve the current Google session even
    // when this browser has no Push subscription yet.
    reportPermission();
    try{
      var key='hs-push-identity-link-at';
      var last=Number(sessionStorage.getItem(key)||0);
      if(Date.now()-last<5000)return;
      sessionStorage.setItem(key,String(Date.now()));
    }catch(e){}
    getReg().then(function(reg){return reg.pushManager.getSubscription()}).then(function(sub){
      if(!sub)return;
      return post('/api/push/subscribe',{action:'get',endpoint:sub.endpoint}).then(function(result){reportPermission(true);return result});
    }).catch(function(){});
  }
  linkExistingSubscription();
  window.addEventListener('focus',function(){linkExistingSubscription();updateBellPushState()});
  window.addEventListener('pageshow',updateBellPushState);
  window.addEventListener('pageshow',linkExistingSubscription);
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')linkExistingSubscription()});

  function registerDefaultPush(){
    if(!supported)return Promise.reject(new Error('המכשיר או הדפדפן אינם תומכים בהתראות.'));
    if(Notification.permission!=='granted')return Promise.reject(new Error('עדיין לא ניתנה הרשאה להתראות.'));
    var stage='service_worker';
    return getReg().then(function(reg){
      stage='existing_subscription';
      return reg.pushManager.getSubscription().then(function(sub){
        if(sub)return sub;
        stage='push_config';
        return fetch('/api/push/config',{cache:'no-store'}).then(function(r){
          return r.json().then(function(d){
            if(!r.ok||!d.publicKey){stage='push_config_server';throw new Error(d.error||'שרת האתר לא סיפק מפתח להתראות (HTTP '+r.status+').')}
            return d.publicKey;
          });
        }).catch(function(e){
          if(stage==='push_config'&&e instanceof TypeError)throw new Error('לא ניתן להתחבר לשרת האתר כדי לקבל את הגדרות ההתראות. בדוק את החיבור לאינטרנט ונסה שוב.');
          throw e;
        }).then(function(key){
          stage='browser_push_service';
          return reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64ToBytes(key)}).catch(function(e){
            var raw=(e&&e.message)||'',name=(e&&e.name)||'UnknownError';
            if(/push service error|service_error/i.test(raw)){
              var err=new Error('הדפדפן נכשל ביצירת מנוי בשירות ההתראות (SERVICE_ERROR). הכשל התרחש בשירות ההתראות של הדפדפן, לפני שהאתר קיבל את פרטי המנוי. הדפדפן לא מסר אם המקור הוא שירות Google, תקשורת הרשת או המכשיר. נסה שוב מאוחר יותר או דרך פרופיל Chrome אחר.');
              err.code='PUSH_SERVICE_ERROR';err.stage=stage;err.originalName=name;throw err;
            }
            var err2=new Error('הדפדפן דחה את יצירת מנוי ההתראות ('+name+'): '+(raw||'לא נמסר פירוט נוסף.'));
            err2.code=name;err2.stage=stage;throw err2;
          });
        });
      });
    }).then(function(sub){
      stage='site_registration';
      return post('/api/push/subscribe',{action:'set',endpoint:sub.endpoint,prefs:{lottery:{on:false,mode:'now',hour:8},products:{on:false,mode:'now',hour:8},bulletin:{on:false,mode:'now',hour:8},news:{on:false,mode:'now',hour:8}}});
    }).then(function(result){reportPermission(true);return result}).catch(function(e){
      if(e&&e.code)return Promise.reject(e);
      var message=(e&&e.message)||'שגיאה לא מזוהה';
      if(stage==='service_worker')message='לא ניתן להפעיל את Service Worker של האתר: '+message;
      else if(stage==='push_config_server')message='שרת האתר לא הצליח לספק את הגדרות ההתראות: '+message;
      else if(stage==='site_registration')message='הדפדפן יצר מנוי, אך שרת האתר לא הצליח לשמור אותו: '+message;
      var wrapped=new Error(message);wrapped.code='PUSH_'+stage.toUpperCase();wrapped.stage=stage;throw wrapped;
    });
  }
  window.HSRegisterDefaultPush=registerDefaultPush;
  window.HSOpenPushModal=openModal;
  function openGoogleDisconnectConfirm(){
    if(document.getElementById('hs-google-confirm'))return;
    var ov=document.createElement('div');ov.id='hs-google-confirm';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-labelledby','hs-google-confirm-title');
    ov.innerHTML='<div class="gc-card"><h2 id="hs-google-confirm-title">ניתוק חשבון Google?</h2><p>החשבון שלך מחובר כרגע לאתר.<br>האם ברצונך להתנתק?</p><div class="gc-actions"><button type="button" class="gc-cancel">ביטול</button><button type="button" class="gc-disconnect">ניתוק חשבון</button></div></div>';
    document.body.appendChild(ov);var cancel=ov.querySelector('.gc-cancel'),disconnect=ov.querySelector('.gc-disconnect');
    function close(){if(ov.parentNode)ov.parentNode.removeChild(ov)}
    cancel.addEventListener('click',close);ov.addEventListener('click',function(e){if(e.target===ov)close()});
    disconnect.addEventListener('click',function(){disconnect.disabled=true;cancel.disabled=true;disconnect.textContent='מתנתק...';fetch('/api/family/auth/logout',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}'}).then(function(r){if(!r.ok)throw new Error('שרת האתר לא אישר את הניתוק');location.reload()}).catch(function(){disconnect.disabled=false;cancel.disabled=false;disconnect.textContent='נסה שוב';var p=ov.querySelector('p');p.textContent='לא הצלחנו לנתק את החשבון. בדוק את החיבור ונסה שוב.'})});
    cancel.focus();
  }

  function updateBellPushState(){
    var bell=document.getElementById('push-header-btn');if(!bell)return;
    var mark=bell.querySelector('.hs-push-state');
    function setState(symbol,color,label){
      bell.dataset.pushState=color;
      if(mark){mark.textContent=symbol;mark.style.background=color==='green'?'#159447':color==='red'?'#b42332':'#c58a18';}
      bell.setAttribute('aria-label','התראות מהאתר: '+label);
    }
    if(!supported||!window.Notification||!navigator.serviceWorker){
      setState('×','red','הדפדפן אינו תומך בהתראות');return;
    }
    var permission=Notification.permission;
    if(permission==='denied'){setState('×','red','ההרשאה חסומה בדפדפן');return;}
    if(permission!=='granted'){setState('-','orange','טרם ניתנה החלטה לגבי הרשאת הדפדפן');return;}
    setState('✓','orange','אישור קבלת התראות בדפדפן');
    getReg().then(function(reg){return reg.pushManager.getSubscription()}).then(function(sub){
      if(sub){
        // Check the persistent server-side person link, not the current Google session.
        return post('/api/push/subscribe',{action:'get',endpoint:sub.endpoint}).then(function(status){
          if(status&&status.identityLinked){
            setState('✓','green','הרשאת דפדפן, מנוי Push וקישור משתמש שמורים ופעילים');
          }else{
            setState('✓','orange','הרשאת דפדפן ומנוי Push פעילים, אך המכשיר אינו מקושר למשתמש');
          }
        }).catch(function(){
          setState('✓','orange','הרשאת הדפדפן ניתנה, אך לא ניתן לבדוק כרגע את קישור המכשיר למשתמש');
        });
      }
      return fetch('/api/family/auth/session',{credentials:'same-origin',cache:'no-store'}).then(function(r){if(!r.ok)throw new Error('session');return r.json()}).catch(function(){return{authenticated:false}}).then(function(session){
        if(!session||!session.authenticated)return;
        setState('✓','red','הרשאת דפדפן מאושרת אך מנוי Push אינו פעיל');
        var retryKey='hs-push-auto-register-at',last=0;
        try{last=Number(sessionStorage.getItem(retryKey)||0)}catch(e){}
        if(Date.now()-last<30000)return;
        try{sessionStorage.setItem(retryKey,String(Date.now()))}catch(e){}
        registerDefaultPush().then(function(){updateBellPushState()}).catch(function(error){
          setState('✓','red','מנוי Push לא פעיל: '+((error&&error.message)||'הרישום האוטומטי נכשל'));
        });
      });
    }).catch(function(){});
  }


  var compactHeaderCss=document.createElement('style');
  compactHeaderCss.textContent='@media(max-width:480px){.bar{padding:8px 12px;gap:8px}.brand{font-size:1.22rem}#burger,#push-header-btn,#hs-google-header-btn{width:34px;height:34px;min-width:34px;border-radius:10px}#burger{font-size:1.45rem}#push-header-btn{font-size:1.05rem}#hs-google-header-btn svg{width:24px;height:24px}#push-header-btn .hs-push-state,#hs-google-header-btn .hs-google-state{width:13px;height:13px;font-size:9px;border-width:1.5px}#install-app{width:66px!important;min-width:66px!important;flex-basis:66px!important;font-size:.7rem!important;padding:5px 4px!important}}';
  document.head.appendChild(compactHeaderCss);
  function inject(){
    var burger=document.getElementById('burger');
    if(!burger||document.getElementById('push-header-btn'))return;
    var b=document.createElement('button');
    b.type='button';b.id='push-header-btn';b.className='chip';
    b.setAttribute('aria-label','פתיחת הגדרות התראות');
    b.setAttribute('title','התראות מהאתר');
    b.innerHTML='🔔<span class="hs-push-state" aria-hidden="true">×</span>';
    b.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();openModal()});
    burger.parentNode.insertBefore(b,burger);
    updateBellPushState();
    var g=document.createElement('button');g.type='button';g.id='hs-google-header-btn';g.setAttribute('aria-label','התחברות באמצעות Google');g.title='התחברות באמצעות Google';
    g.innerHTML='<svg viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="hs-user-blue" x1="7" y1="4" x2="40" y2="45" gradientUnits="userSpaceOnUse"><stop stop-color="#8fd4ff"/><stop offset=".38" stop-color="#347fc9"/><stop offset="1" stop-color="#102d61"/></linearGradient><linearGradient id="hs-user-shine" x1="12" y1="5" x2="35" y2="29" gradientUnits="userSpaceOnUse"><stop stop-color="#fff" stop-opacity=".48"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><filter id="hs-user-shadow" x="-25%" y="-25%" width="150%" height="160%"><feGaussianBlur in="SourceAlpha" stdDeviation="1.4"/><feOffset dy="1.5"/><feComponentTransfer><feFuncA type="linear" slope=".45"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs><circle cx="24" cy="23" r="21.5" fill="#071a35" opacity=".65"/><circle cx="24" cy="22" r="21" fill="url(#hs-user-blue)" stroke="#a9ddff" stroke-width="1.4"/><path d="M5 21C7 10 15 2 26 2c7 0 13 4 16 10-8-5-22-5-37 9Z" fill="url(#hs-user-shine)"/><g filter="url(#hs-user-shadow)" fill="#f7fbff" stroke="#d8edff" stroke-width=".65"><circle cx="24" cy="16.5" r="7.2"/><path d="M9.2 38.2c1.7-8.1 7-12.3 14.8-12.3s13.1 4.2 14.8 12.3c.3 1.4-.8 2.6-2.2 2.6H11.4c-1.4 0-2.5-1.2-2.2-2.6Z"/></g><path d="M8 31c4-5 8-7 13-7" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="1.2" stroke-linecap="round"/></svg><span class="hs-google-state" aria-hidden="true">×</span>';
    g.onclick=function(e){
      e.preventDefault();
      e.stopPropagation();
      g.disabled=true;
      g.style.transform='scale(.94)';
      setTimeout(function(){g.disabled=false;g.style.transform=''},180);
      if(g.dataset.authenticated==='true'){openGoogleDisconnectConfirm();return}
      if(typeof window.HSQuickGoogleLogin==='function'){
        try{window.HSQuickGoogleLogin();}catch(err){console.error('Header Google login click failed:',err);if(typeof window.showBirthdayToast==='function')window.showBirthdayToast('פתיחת ההתחברות נכשלה. בדוק את חיבור האינטרנט ונסה שוב.');}
        return;
      }
      if(typeof window.showBirthdayToast==='function')window.showBirthdayToast('מנגנון ההתחברות של Google לא נטען. רענן את האתר ונסה שוב.');
      else alert('מנגנון ההתחברות של Google לא נטען. רענן את האתר ונסה שוב.');
    };
    burger.parentNode.insertBefore(g,b);
    fetch('/api/family/auth/session',{credentials:'same-origin',cache:'no-store'}).then(function(r){if(!r.ok)throw new Error('session');return r.json()}).then(function(s){g.dataset.authenticated=s.authenticated?'true':'false';g.querySelector('.hs-google-state').textContent=s.authenticated?'✓':'×';g.setAttribute('aria-label',s.authenticated?'חשבון Google מחובר':'התחברות באמצעות Google')}).catch(function(){g.dataset.authenticated='false';g.querySelector('.hs-google-state').textContent='×'});
  }
  function start(){inject();setTimeout(inject,1500);setTimeout(inject,4000)}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();