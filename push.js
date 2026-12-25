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
    {k:'news',l1:'מודעות',l2:'ועדכונים'}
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
  +'#push-header-btn{width:42px;height:42px;min-width:42px;padding:0;display:inline-flex;align-items:center;justify-content:center;border:1px solid rgba(243,213,138,.42);border-radius:12px;background:rgba(255,255,255,.08);color:#f3d58a;font-size:1.25rem;line-height:1;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.2);transition:background .2s,border-color .2s}'
  +'#push-header-btn:hover{background:rgba(243,213,138,.14);border-color:#f3d58a}'
  +'#push-header-btn:focus-visible{outline:2px solid #f3d58a;outline-offset:3px}'
  +'@media(max-width:480px){#hs-push{padding:5px}#hs-push .pc{max-height:calc(100dvh - 10px);padding:11px 9px 8px;border-radius:17px}#hs-push .hd{margin-bottom:7px;padding-bottom:6px}#hs-push .hd h2{font-size:1.22rem}#hs-push .row{padding:7px 9px;margin-bottom:4px}#hs-push .btns{gap:6px}#hs-push button{padding:8px 7px;font-size:.88rem}}'
  +'@media(prefers-reduced-motion:reduce){#hs-push .row,#hs-push .tp,#hs-push button{transition:none}}';
  var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);

  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  function pad(h){return (h<10?'0':'')+h+':00'}
  function b64ToBytes(b){b=b.replace(/-/g,'+').replace(/_/g,'/');while(b.length%4)b+='=';var r=atob(b),o=new Uint8Array(r.length);for(var i=0;i<r.length;i++)o[i]=r.charCodeAt(i);return o}
  function post(path,body){return fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}).then(function(r){return r.json().catch(function(){return{}}).then(function(d){if(!r.ok)throw new Error(d.error||'שגיאה');return d})})}
  function getReg(){return Promise.race([navigator.serviceWorker.ready,new Promise(function(_,rej){setTimeout(function(){rej(new Error('האפליקציה עדיין לא מוכנה. נסו שוב בעוד רגע.'))},6000)})])}

  function openModal(){
    if(document.getElementById('hs-push'))return;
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
    if(!supported){
      warn=isIOS?'כדי לקבל התראות באייפון: פתחו את האתר בספארי, לחצו על שיתוף ← "הוסף למסך הבית", ופתחו את האתר מהאייקון שנוסף במסך הבית (נדרש iOS 16.4 ומעלה).':'הדפדפן הזה אינו תומך בהתראות מהאתר.';
    }else if(window.Notification&&Notification.permission==='denied'){
      warn='ההתראות חסומות בדפדפן עבור האתר. יש לאפשר אותן בהגדרות הדפדפן ואז לנסות שוב.';
    }
    var ov=document.createElement('div');
    ov.id='hs-push';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');
    ov.innerHTML='<div class="pc"><button type="button" class="xbtn" id="hs-x" aria-label="סגירה">&times;</button><div class="hd"><h2>🔔 התראות מהאתר</h2><p class="sub">בחרו על מה לקבל התראה, ומתי.</p></div>'+rows
      +'<div class="msg'+(warn?' err':'')+'">'+esc(warn)+'</div>'
      +'<div class="btns"><button type="button" class="pri" id="hs-save">שמירה</button><button type="button" class="off" id="hs-off">כיבוי כל ההתראות</button><button type="button" id="hs-close">סגירה</button></div>'
      +'<p class="shab"><strong>לא יישלחו הודעות בשבתות וחגים (לפי שעון ישראל)</strong></p></div>';
    document.body.appendChild(ov);
    var msg=ov.querySelector('.msg');
    function say(t,err){msg.textContent=t;msg.className='msg'+(err?' err':'')}

    function markSel(row,h){
      [].forEach.call(row.querySelectorAll('.it'),function(it){it.classList.toggle('sel',Number(it.getAttribute('data-h'))===h)});
    }
    function syncWheel(row){
      var sel=row.querySelector('.hr'),w=row.querySelector('.wheel'),h=parseInt(sel.value,10);
      w.scrollTop=(h-HOUR_MIN)*ITEM;
      markSel(row,h);
    }
    function refreshDaily(row){
      var daily=row.querySelector('input[type=radio][value="daily"]').checked;
      var tp=row.querySelector('.tp');
      tp.classList.toggle('dis',!daily);
      row.querySelector('.hr').disabled=!daily;
      if(daily)setTimeout(function(){syncWheel(row)},0);
    }
    function refreshRow(row){
      row.classList.toggle('on',row.querySelector('.on').checked);
      refreshDaily(row);
    }

    [].forEach.call(ov.querySelectorAll('.row'),function(r){
      r.querySelector('.on').addEventListener('change',function(){refreshRow(r)});
      [].forEach.call(r.querySelectorAll('input[type=radio]'),function(rad){rad.addEventListener('change',function(){refreshDaily(r)})});
      var w=r.querySelector('.wheel'),timer=0;
      w.addEventListener('scroll',function(){
        clearTimeout(timer);
        timer=setTimeout(function(){
          var idx=Math.round(w.scrollTop/ITEM);
          idx=Math.max(0,Math.min(HOUR_MAX-HOUR_MIN,idx));
          var h=HOUR_MIN+idx;
          r.querySelector('.hr').value=String(h);
          markSel(r,h);
        },80);
      });
      [].forEach.call(r.querySelectorAll('.it'),function(it){
        it.addEventListener('click',function(){
          var h=Number(it.getAttribute('data-h'));
          w.scrollTo({top:(h-HOUR_MIN)*ITEM,behavior:'smooth'});
          r.querySelector('.hr').value=String(h);
          markSel(r,h);
        });
      });
      refreshRow(r);
    });

    function collect(){
      var prefs={};
      [].forEach.call(ov.querySelectorAll('.row'),function(r){
        var k=r.getAttribute('data-k');
        var mode=r.querySelector('input[type=radio]:checked');
        prefs[k]={on:r.querySelector('.on').checked,mode:mode?mode.value:'now',hour:parseInt(r.querySelector('.hr').value,10)};
      });
      return prefs;
    }
    function apply(prefs){
      [].forEach.call(ov.querySelectorAll('.row'),function(r){
        var p=prefs[r.getAttribute('data-k')];if(!p)return;
        r.querySelector('.on').checked=!!p.on;
        var rad=r.querySelector('input[type=radio][value="'+(p.mode==='daily'?'daily':'now')+'"]');if(rad)rad.checked=true;
        if(p.hour)r.querySelector('.hr').value=String(p.hour);
        refreshRow(r);
      });
    }
    function close(){if(ov.parentNode)ov.parentNode.removeChild(ov)}
    ov.addEventListener('click',function(e){if(e.target===ov)close()});
    ov.querySelector('#hs-close').addEventListener('click',close);
    ov.querySelector('#hs-x').addEventListener('click',close);

    if(supported){
      getReg().then(function(reg){return reg.pushManager.getSubscription()}).then(function(sub){
        if(sub)return post('/api/push/subscribe',{action:'get',endpoint:sub.endpoint}).then(function(d){if(d&&d.prefs)apply(d.prefs)});
      }).catch(function(){});
    }

    var save=ov.querySelector('#hs-save'),off=ov.querySelector('#hs-off');
    save.addEventListener('click',function(){
      if(!supported){say(warn,true);return}
      var prefs=collect();
      var any=Object.keys(prefs).some(function(k){return prefs[k].on});
      if(!any){say('לא נבחרה אף קטגוריה. כדי לכבות הכול לחצו על "כיבוי כל ההתראות".',true);return}
      save.disabled=true;say('שומר...');
      Notification.requestPermission().then(function(perm){
        if(perm!=='granted')throw new Error('לא ניתנה הרשאה להתראות.');
        return getReg();
      }).then(function(reg){
        return reg.pushManager.getSubscription().then(function(sub){
          if(sub)return sub;
          return fetch('/api/push/config',{cache:'no-store'}).then(function(r){return r.json().then(function(d){if(!r.ok||!d.publicKey)throw new Error(d.error||'ההתראות אינן זמינות כרגע');return d.publicKey})}).then(function(key){
            return reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64ToBytes(key)});
          });
        });
      }).then(function(sub){
        return post('/api/push/subscribe',{action:'set',endpoint:sub.endpoint,prefs:prefs});
      }).then(function(){
        say('נשמר! ההתראות הופעלו.');
      }).catch(function(e){
        say((e&&e.message)||'לא ניתן להפעיל התראות כרגע.',true);
      }).then(function(){save.disabled=false});
    });
    off.addEventListener('click',function(){
      if(!supported){close();return}
      off.disabled=true;say('מכבה...');
      getReg().then(function(reg){return reg.pushManager.getSubscription()}).then(function(sub){
        if(!sub)return;
        return post('/api/push/subscribe',{action:'remove',endpoint:sub.endpoint}).then(function(){return sub.unsubscribe()});
      }).then(function(){
        apply({lottery:{on:false},products:{on:false},bulletin:{on:false},news:{on:false}});
        say('כל ההתראות כובו.');
      }).catch(function(e){say((e&&e.message)||'לא ניתן לכבות כרגע.',true)}).then(function(){off.disabled=false});
    });
  }

  function inject(){
    var burger=document.getElementById('burger');
    if(!burger||document.getElementById('push-header-btn'))return;
    var b=document.createElement('button');
    b.type='button';b.id='push-header-btn';b.className='chip';
    b.setAttribute('aria-label','פתיחת הגדרות התראות');
    b.setAttribute('title','התראות מהאתר');
    b.innerHTML='🔔';
    b.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();openModal()});
    burger.parentNode.insertBefore(b,burger);
  }
  function start(){inject();setTimeout(inject,1500);setTimeout(inject,4000)}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
