var EMB=window.HERSHKOP_EMBEDDED_DATA;
function A(i){i=String(i);return i.charAt(0)==="/"||/^https?:\/\//i.test(i)?i:"img/"+i+".jpg"}

var HOME_PARASHA="";var HOME_TILE_IMAGES={"#shop-all":"/img/hersh-shop-wide.png","#fathers":"/img/avot-uvanim-wide.png","#bulletin":"/img/weekly_bulletin_banner_v7.png","#links":"/img/hersh-kishurim-wide.png"};
var page="home";
var routeScrollPositions={};
var routeScrollY=0;
var routeScrollRestoring=false;
try{if("scrollRestoration" in history)history.scrollRestoration="manual"}catch(e){}
window.addEventListener("scroll",function(){if(routeScrollRestoring)return;routeScrollY=window.scrollY||window.pageYOffset||0;routeScrollPositions[page]=routeScrollY},{passive:true});
document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href^=\"#\"]");if(a){routeScrollY=window.scrollY||window.pageYOffset||0;routeScrollPositions[page]=routeScrollY} },true);
function route(){
  var h=(location.hash||"#home").slice(1);
  var previousPage=page||"";
  if(previousPage)routeScrollPositions[previousPage]=routeScrollY;
  page=h;var sec=h.indexOf("shop-")===0?"shop":h;
  if(!document.getElementById(sec)){sec="home";page="home"}
  var targetScrollY=Object.prototype.hasOwnProperty.call(routeScrollPositions,page)?routeScrollPositions[page]:0;
  document.querySelectorAll(".sec").forEach(function(s){s.classList.toggle("on",s.id===sec)});
  document.querySelectorAll("nav a").forEach(function(a){a.classList.toggle("on",a.getAttribute("data-p")===page)});
  if(sec==="shop")document.getElementById("shoptitle").textContent=TIERS[page.slice(5)]||TIERS.all;
  var dd=document.getElementById("dd");if(dd)dd.classList.remove("open");
  if(sec==="shop")document.getElementById("shban").innerHTML=banHtml(page.slice(5));
if(sec==="shop"){document.getElementById("schips").innerHTML=["all","100","250","over"].map(function(k){return '<a class="chip'+(page==="shop-"+k?' on':'')+'" href="#shop-'+k+'">'+TIERS[k].replace("מוצרים ","")+'</a>'}).join("");renderTagFilters();}
document.getElementById("shopedit").innerHTML=cloud&&sec==="shop"?'<p><button class="btn alt" data-edit="shop">✏ ניהול מוצרים</button></p>':'';document.documentElement.classList.toggle("nosc",sec==="bulletin");document.documentElement.style.setProperty("--hh",document.querySelector("header").offsetHeight+"px");closeSideMenu();if(sec==="admin")renderAdmin();if(PAGES[sec])pageRender(sec);if(sec==="home")homeRender();render();if(!(sec==="shop"&&previousPage.indexOf("shop-")===0))pgAnim(sec);
  routeScrollY=targetScrollY;routeScrollRestoring=true;window.scrollTo(0,targetScrollY);
  requestAnimationFrame(function(){window.scrollTo(0,targetScrollY);requestAnimationFrame(function(){window.scrollTo(0,targetScrollY);routeScrollRestoring=false;})});
}
function closeSideMenu(){var h=document.querySelector("header"),b=document.getElementById("menu-backdrop"),g=document.getElementById("burger");h.classList.remove("open");document.body.classList.remove("menu-open");document.documentElement.classList.remove("menu-open");b.classList.remove("show");g.setAttribute("aria-expanded","false");g.setAttribute("aria-label","פתיחת תפריט")}
document.addEventListener("click",function(e){var h=document.querySelector("header");if(!h.classList.contains("open"))return;if(e.target.closest("nav")||e.target.closest("#burger")||e.target.closest("#push-header-btn"))return;closeSideMenu();if(e.target.closest("header")){e.preventDefault();e.stopImmediatePropagation()}},true);
document.getElementById("menu-backdrop").addEventListener("click",function(){closeSideMenu()});document.addEventListener("keydown",function(e){if(e.key==="Escape"&&document.querySelector("header").classList.contains("open")){document.querySelector("header").classList.remove("open");document.body.classList.remove("menu-open");document.documentElement.classList.remove("menu-open");document.getElementById("menu-backdrop").classList.remove("show");document.getElementById("burger").setAttribute("aria-expanded","false")}});
document.addEventListener("click",function(e){var b=e.target.closest&&e.target.closest("button[data-stock-request]");if(!b)return;var productId=b.dataset.stockRequest,name=b.dataset.stockName||"";b.disabled=true;fetch("/api/stock-requests",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({productId,name})}).then(function(r){return r.json().then(function(d){if(!r.ok)throw new Error(d.error||"לא ניתן לשלוח בקשה");return d})}).then(function(){alert("בקשת חידוש מלאי נשלחה");b.textContent="הבקשה נשלחה"}).catch(function(err){alert(err.message||"שליחת הבקשה נכשלה");b.disabled=false})});
document.addEventListener("click",function(e){
  var t=e.target;
  if(t.id==="ddb"){document.getElementById("dd").classList.toggle("open");return}
  if(t.dataset.f){filter=t.dataset.f;render();return}
  if(t.dataset.tag){tagFilter=t.dataset.tag;renderTagFilters();render();return}
  if(t.dataset.galleryStep||t.dataset.galleryIndex!==undefined){var g=t.closest("[data-gallery]");if(g){var photos=[].slice.call(g.querySelectorAll(".product-photo")),dots=[].slice.call(g.querySelectorAll("[data-gallery-index]"));var current=photos.findIndex(function(p){return p.classList.contains("active")});var next=t.dataset.galleryIndex!==undefined?Number(t.dataset.galleryIndex):(current+Number(t.dataset.galleryStep)+photos.length)%photos.length;photos.forEach(function(p,i){p.classList.toggle("active",i===next)});dots.forEach(function(d,i){d.classList.toggle("active",i===next)})}return}
  if(t.dataset.a){if(window.HSShopGoogleAuthenticated!==true){showBirthdayToast("נדרשת התחברות לביצוע רכישה");return}var id=t.dataset.id;var pr=PRODUCTS.filter(function(z){return String(z.id)===String(id)})[0],mx=pr&&pr.s!=null&&pr.s!==""?Math.max(0,+pr.s):1e9;cart[id]=Math.min(mx,Math.max(0,(cart[id]||0)+(t.dataset.a==="plus"?1:-1)));render();return}
  if(t.id==="open")document.getElementById("modal").classList.add("show");
  if(t.id==="close"||t.id==="modal")document.getElementById("modal").classList.remove("show");
});

document.addEventListener("pointerdown",function(e){
 var g=e.target.closest&&e.target.closest("[data-gallery]");
 if(!g||e.target.closest("button"))return;
 g._gallerySwipe={id:e.pointerId,x:e.clientX,y:e.clientY};
});
document.addEventListener("pointerup",function(e){
 var g=e.target.closest&&e.target.closest("[data-gallery]"),st=g&&g._gallerySwipe;
 if(!st||st.id!==e.pointerId)return;
 g._gallerySwipe=null;
 var dx=e.clientX-st.x,dy=e.clientY-st.y;
 if(Math.abs(dx)<38||Math.abs(dx)<Math.abs(dy)*1.2)return;
 var photos=[].slice.call(g.querySelectorAll(".product-photo")),dots=[].slice.call(g.querySelectorAll("[data-gallery-index]"));
 if(photos.length<2)return;
 var current=photos.findIndex(function(p){return p.classList.contains("active")});
 var next=(current+(dx<0?1:-1)+photos.length)%photos.length;
 photos.forEach(function(p,i){p.classList.toggle("active",i===next)});
 dots.forEach(function(d,i){d.classList.toggle("active",i===next)});
});
document.addEventListener("pointercancel",function(e){
 var g=e.target.closest&&e.target.closest("[data-gallery]");if(g)g._gallerySwipe=null;
});

window.addEventListener("hashchange",route);
var cloud=null,asset=null,tab="p",ek=null,FB=0,BULL=[{id:"ccce2bff948f1ae6f3c7a040324d06e2"},{id:"b48345d660a92a91027dc41c697b333e"},{id:"10f0968de19241392f7d0ffe2756590f"},{id:"87d8b4edd4991bb920be521a149670ee"}],BW=2,BT="עלון שבועי – פרשת תולדות";
function bullHtml(){var im=BULL.filter(function(f){return!f.pdf}),pd=BULL.filter(function(f){return f.pdf}),h='';
if(im.length)h+='<div class="fb" id="fb"><div class="fbw"><div class="fbs" id="fbs">'+im.map(function(f,i){return '<img class="fbp" src="'+A(f.id)+'" alt="עמוד '+(i+1)+'" draggable="false">'}).join("")+'</div></div><div class="fbc"><button type="button" class="chip" data-fb="prev">› הקודם</button><span id="fbn"></span><button type="button" class="chip" data-fb="next">הבא ‹</button><button type="button" class="chip" data-fb="zoom" aria-label="הגדלה">🔍</button><button type="button" class="chip" data-fb="full" id="fbf" aria-label="מסך מלא">⛶</button></div></div>';
pd.forEach(function(f){h+='<object class="bull" data="'+A(f.id)+'" type="application/pdf"><a class="btn" href="'+A(f.id)+'" target="_blank" rel="noopener">פתיחת העלון (PDF)</a></object>'});
return h||'<p class="lead">העלון יעלה בקרוב.</p>'}
function fbShow(n){var s=document.getElementById("fbs");if(!s)return;var p=s.children,c=p.length;FB=Math.max(0,Math.min(c-1,n));for(var i=0;i<c;i++){p[i].style.transform=i<FB?"rotateY(180deg)":"none";p[i].style.zIndex=i<FB?i:1000-i}document.getElementById("fbn").textContent=(FB+1)+" / "+c}
function fbInit(){var s=document.getElementById("fbs");if(!s)return;var f=s.firstChild,ar=function(){if(f.naturalWidth)s.style.setProperty("--ar",f.naturalWidth+"/"+f.naturalHeight)};if(f.complete)ar();else f.onload=ar;if(!(document.fullscreenEnabled||document.webkitFullscreenEnabled))document.getElementById("fbf").hidden=true;fbShow(0)}
document.addEventListener("click",function(e){var t=e.target,a=t.dataset&&t.dataset.fb,b=document.getElementById("fb");if(!b)return;
if(a==="next")fbShow(FB+1);else if(a==="prev")fbShow(FB-1);else if(a==="zoom")pzSet(PZ.s>1.01?1:2.5);
else if(a==="full"){try{if(document.fullscreenElement)document.exitFullscreen();else(b.requestFullscreen||b.webkitRequestFullscreen).call(b)}catch(x){}}
else if(false){var r=document.getElementById("fbs").getBoundingClientRect();fbShow(e.clientX<r.left+r.width/2?FB+1:FB-1)}});
var tx=null;document.addEventListener("touchstart",function(e){var b=document.getElementById("fb");tx=false&&b&&e.target.closest&&e.target.closest("#fbs")&&!b.classList.contains("z")?e.touches[0].clientX:null},{passive:true});
document.addEventListener("touchend",function(e){if(tx==null)return;var d=e.changedTouches[0].clientX-tx;tx=null;if(Math.abs(d)>40)fbShow(d>0?FB+1:FB-1)},{passive:true});
var FA=0,DR=null;
function clipP(pts,keep,n,m){var out=[],k=keep?1:-1;for(var i=0;i<pts.length;i++){var a=pts[i],b=pts[(i+1)%pts.length],da=k*((a[0]-m[0])*n[0]+(a[1]-m[1])*n[1]),db=k*((b[0]-m[0])*n[0]+(b[1]-m[1])*n[1]);if(da>=0)out.push(a);if((da>=0)!==(db>=0)){var t=da/(da-db);out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])])}}return out}
function bullHtml(){var im=BULL.filter(function(f){return!f.pdf}),pd=BULL.filter(function(f){return f.pdf}),h='';
if(im.length)h+='<div class="fb" id="fb"><div class="fbw"><div class="fbs" id="fbs">'+im.map(function(f,i){return '<img class="fbp" src="'+A(f.id)+'" alt="עמוד '+(i+1)+'" draggable="false">'}).join("")+'<div class="fbfw" id="fbfw"><div class="fbf" id="fbf2"></div></div><span id="fbn" class="fbn2"></span><div class="fbe fbe-n" id="fbeN"></div><div class="fbe fbe-p" id="fbeP"></div></div></div><div class="fbc"><button type="button" class="chip" data-fb="prev">› הקודם</button><span id="fbn"></span><button type="button" class="chip" data-fb="next">הבא ‹</button><button type="button" class="chip" data-fb="zoom" aria-label="הגדלה">🔍</button><button type="button" class="chip" data-fb="full" id="fbf" aria-label="מסך מלא">⛶</button><button type="button" class="chip" data-fb="sharem" aria-label="שיתוף">⤴</button></div><input type="range" id="fbr" min="1" max="'+im.length+'" value="1" dir="rtl" aria-label="עמוד"></div>';
pd.forEach(function(f){h+='<object class="bull" data="'+A(f.id)+'" type="application/pdf"><a class="btn" href="'+A(f.id)+'" target="_blank" rel="noopener">פתיחת העלון (PDF)</a></object>'});
return h||'<p class="lead">העלון יעלה בקרוב.</p>'}
function fbPg(){return document.getElementById("fbs").querySelectorAll(".fbp")}
function fbIdle(){var p=fbPg();for(var i=0;i<p.length;i++){p[i].style.visibility=i===FB?"visible":"hidden";p[i].style.clipPath="none";p[i].style.zIndex=1}document.getElementById("fbfw").style.display="none";document.getElementById("fbn").textContent=(FB+1)+" / "+p.length;document.getElementById("fbr").value=FB+1;document.getElementById("fbeN").style.display=FB<p.length-1?"":"none";document.getElementById("fbeP").style.display=FB>0?"":"none"}
function fbPaint(ti,bi,P){document.getElementById("fbeN").style.display="none";document.getElementById("fbeP").style.display="none";var s=document.getElementById("fbs"),p=fbPg(),W=s.clientWidth,H=s.clientHeight,C=[0,H],fw=document.getElementById("fbfw"),fl=document.getElementById("fbf2");
for(var i=0;i<p.length;i++){p[i].style.visibility=(i===ti||i===bi)?"visible":"hidden";p[i].style.zIndex=i===ti?3:2;p[i].style.clipPath="none"}
var dx=P[0]-C[0],dy=P[1]-C[1],L=Math.sqrt(dx*dx+dy*dy);if(L<1){fw.style.display="none";return}
var n=[dx/L,dy/L],m=[(P[0]+C[0])/2,(P[1]+C[1])/2],rect=[[0,0],[W,0],[W,H],[0,H]],R=clipP(rect,1,n,m),Q=clipP(rect,0,n,m);
function pg(a){return a.length>2?"polygon("+a.map(function(q){return q[0].toFixed(1)+"px "+q[1].toFixed(1)+"px"}).join(",")+")":"polygon(0 0,0 0,0 0)"}
p[ti].style.clipPath=pg(R);var k=2*(m[0]*n[0]+m[1]*n[1]);fw.style.display="block";fl.style.clipPath=pg(Q);
fl.style.transform="matrix("+(1-2*n[0]*n[0])+","+(-2*n[0]*n[1])+","+(-2*n[0]*n[1])+","+(1-2*n[1]*n[1])+","+k*n[0]+","+k*n[1]+")";
var th=Math.atan2(n[0],-n[1]),ln=Math.abs(W*Math.sin(th))+Math.abs(H*Math.cos(th)),t0=ln/2+((m[0]-W/2)*n[0]+(m[1]-H/2)*n[1]);
fl.style.background="linear-gradient("+th+"rad,#fff 0,#f2f2f2 "+Math.max(0,t0-70)+"px,#cfcfcf "+Math.max(0,t0-8)+"px,#9a9a9a "+t0+"px,#9a9a9a 100%)"}
function fbRun(ti,bi,a,z,done){var s=document.getElementById("fbs"),st=performance.now(),du=Math.max(150,700*Math.abs(z-a));FA=1;
function fr(now){var u=Math.min(1,(now-st)/du),e=u<.5?2*u*u:1-Math.pow(-2*u+2,2)/2,t=a+(z-a)*e,W=s.clientWidth,H=s.clientHeight;if(u<1){fbPaint(ti,bi,[2*W*t,H-.28*H*Math.sin(Math.PI*t)]);requestAnimationFrame(fr)}else{FA=0;done()}}
requestAnimationFrame(fr)}
function fbShow(n){if(!document.getElementById("fbs")||FA)return;var c=fbPg().length;n=Math.max(0,Math.min(c-1,n));if(n===FB)return;
if(n===FB+1)fbRun(FB,FB+1,0,1,function(){FB=n;fbIdle()});else if(n===FB-1)fbRun(FB-1,FB,1,0,function(){FB=n;fbIdle()});else{FB=n;fbIdle()}}
function fbInit(){var s=document.getElementById("fbs");if(!s)return;var f=s.querySelector(".fbp"),ar=function(){if(f.naturalWidth){s.style.setProperty("--ar",f.naturalWidth+"/"+f.naturalHeight);s.style.setProperty("--arn",f.naturalWidth/f.naturalHeight)}};if(f.complete)ar();else f.onload=ar;if(!(document.fullscreenEnabled||document.webkitFullscreenEnabled))document.getElementById("fbf").hidden=true;FB=0;FA=0;PT={};G=null;pzSet(1);fbIdle()}
document.addEventListener("pointerdown",function(e){var s=document.getElementById("fbs");if(!s||!e.target.closest||!e.target.closest("#fbs")||PZ.s>1.01||FA)return;var r=s.getBoundingClientRect(),x=e.clientX-r.left,W=r.width,c=fbPg().length,md=0;
if(x<W*.22&&FB<c-1)md=1;else if(x>W*.78&&FB>0)md=-1;if(!md)return;DR={md:md,x0:e.clientX,y0:e.clientY,mv:0,P:null};try{s.setPointerCapture(e.pointerId)}catch(q){}});
document.addEventListener("pointermove",function(e){if(!DR)return;var s=document.getElementById("fbs"),W=s.clientWidth,H=s.clientHeight,dx=e.clientX-DR.x0,dy=e.clientY-DR.y0;if(Math.abs(dx)+Math.abs(dy)>6)DR.mv=1;if(!DR.mv)return;
var px=Math.max(0,Math.min(2*W,DR.md>0?2*dx:2*W+2*dx)),py=Math.max(H*.1,Math.min(H,H+dy));DR.P=[px,py];if(DR.md>0)fbPaint(FB,FB+1,DR.P);else fbPaint(FB-1,FB,DR.P)});
function fbEnd(){if(!DR)return;var d=DR;DR=null;var W=document.getElementById("fbs").clientWidth;if(!d.mv)return;
var t=d.P?d.P[0]/(2*W):(d.md>0?0:1);
if(d.md>0){var go=t>.25;fbRun(FB,FB+1,t,go?1:0,function(){if(go)FB++;fbIdle()})}else{var go2=t<.75;fbRun(FB-1,FB,t,go2?0:1,function(){if(go2)FB--;fbIdle()})}}
document.addEventListener("click",function(e){var t=e.target;if(!t.dataset||t.dataset.fb!=="share")return;var u="https://claude.ai/artifact/B1FsDmGbCj44WiAYfmNxsB#bulletin",n=document.getElementById("fbn"),o=n.textContent,say=function(m){n.textContent=m;setTimeout(function(){n.textContent=o},2500)},cp=function(){if(navigator.clipboard)navigator.clipboard.writeText(u).then(function(){say("הקישור הועתק")},function(){say(u)});else say(u)};
if(navigator.share)navigator.share({title:"עלון שבועי – הרשקופ שול",text:"העלון השבועי של קהילת הרשקופ שול",url:u}).catch(function(er){if(!er||er.name!=="AbortError")cp()});else cp()});
document.addEventListener("pointerup",fbEnd);document.addEventListener("click",function(e){var t=e.target,l=document.getElementById("lbx");if(t.tagName==="IMG"&&t.closest&&t.closest(".card .ph")){document.getElementById("lbi").src=t.src;l.classList.add("show")}else if(t===l||t.id==="lbi")l.classList.remove("show")});
var PZ={s:1,x:0,y:0},PT={},G=null;
function pzApply(){var s=document.getElementById("fbs");if(!s)return;var mx=s.offsetWidth*(PZ.s-1)/2,my=s.offsetHeight*(PZ.s-1)/2;PZ.x=Math.max(-mx,Math.min(mx,PZ.x));PZ.y=Math.max(-my,Math.min(my,PZ.y));s.classList.toggle("zm",PZ.s>1.01);s.style.transform=PZ.s>1.001?"translate("+PZ.x+"px,"+PZ.y+"px) scale("+PZ.s+")":"none"}
function pzSet(v){PZ.s=v;if(v<=1){PZ.x=0;PZ.y=0}pzApply()}
document.addEventListener("pointerdown",function(e){var s=document.getElementById("fbs");if(!s||!e.target.closest||!e.target.closest("#fbs"))return;PT[e.pointerId]=[e.clientX,e.clientY];var k=Object.keys(PT);
if(k.length===2){DR=null;if(!FA)fbIdle();var a=PT[k[0]],b=PT[k[1]],r=s.getBoundingClientRect(),mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2,cx=r.left+r.width/2-PZ.x,cy=r.top+r.height/2-PZ.y;G={d:Math.hypot(a[0]-b[0],a[1]-b[1])||1,s:PZ.s,cx:cx,cy:cy,px:(mx-cx-PZ.x)/PZ.s,py:(my-cy-PZ.y)/PZ.s}}
else if(k.length===1&&PZ.s>1.01)G={pan:1,x0:e.clientX,y0:e.clientY,tx:PZ.x,ty:PZ.y}});
document.addEventListener("pointermove",function(e){if(!PT[e.pointerId])return;PT[e.pointerId]=[e.clientX,e.clientY];if(!G)return;var k=Object.keys(PT);
if(G.pan){if(k.length===1){PZ.x=G.tx+e.clientX-G.x0;PZ.y=G.ty+e.clientY-G.y0;pzApply()}return}
if(k.length>=2){var a=PT[k[0]],b=PT[k[1]],mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2,s=Math.max(1,Math.min(4,G.s*Math.hypot(a[0]-b[0],a[1]-b[1])/G.d));PZ.s=s;PZ.x=mx-G.cx-G.px*s;PZ.y=my-G.cy-G.py*s;pzApply()}});
function pzEnd(e){delete PT[e.pointerId];var k=Object.keys(PT);if(!k.length){G=null;if(PZ.s<1.05)pzSet(1)}else if(k.length<2&&G&&!G.pan)G=null}
document.addEventListener("pointerup",pzEnd);document.addEventListener("pointercancel",pzEnd);
var WIN={wk:"",nums:[331,337,342,343,350],history:[]};
var winnerStatus={};
function refreshWinnerStatus(){fetch("/api/winners",{cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("status");return r.json()}).then(function(d){(d.winners||[]).forEach(function(w){var n=String(w.number),registered=!!w.registered,fullName=[w.firstName,w.lastName].filter(Boolean).join(" ");winnerStatus[n]=registered;var st=document.querySelector('[data-status="'+n+'"]'),bt=document.querySelector('.winner-num[data-winner="'+n+'"]');if(st){st.textContent=registered?(fullName?"זוכה: "+fullName:"נרשם זוכה"):"ממתין לזכייה";st.hidden=false;st.classList.toggle("done",registered)}if(bt)bt.disabled=registered})}).catch(function(){})}
function showWinnerCongrats(){var modal=document.getElementById("winner-congrats"),confetti=document.getElementById("winner-confetti");confetti.innerHTML="";var colors=["#f4c542","#e74c3c","#2ecc71","#3498db","#9b59b6","#ff8c42"];for(var i=0;i<48;i++){var piece=document.createElement("i");piece.style.setProperty("--x",Math.random()*100+"%");piece.style.setProperty("--c",colors[i%colors.length]);piece.style.setProperty("--d",(Math.random()*.9)+"s");piece.style.setProperty("--r",Math.random()*360+"deg");piece.style.setProperty("--drift",(Math.random()*150-75)+"px");confetti.appendChild(piece)}modal.classList.add("show")}
document.getElementById("winner-congrats-close").addEventListener("click",function(){document.getElementById("winner-congrats").classList.remove("show")});
document.getElementById("winner-congrats").addEventListener("click",function(e){if(e.target.id==="winner-congrats")e.currentTarget.classList.remove("show")});
var winnerModalStatePushed=false;
function closeWinnerModal(fromPopState){
 if(winnerModalStatePushed&&!fromPopState){winnerModalStatePushed=false;history.back()}
 else winnerModalStatePushed=false;
 document.getElementById("winner-modal").classList.remove("show");
}
var selectedWinner="";
document.addEventListener("click",function(e){
 var b=e.target.closest&&e.target.closest("[data-winner]");
 if(b){
  var n=String(b.dataset.winner);
  if(winnerStatus[n])return;
  selectedWinner=n;
  document.getElementById("winner-picked").textContent="מספר זכייה: "+n;
  document.getElementById("winner-msg").textContent="";
  document.getElementById("winner-first").value="";
  document.getElementById("winner-last").value="";
  document.getElementById("winner-modal").classList.add("show");
  if(!winnerModalStatePushed){history.pushState({winnerModal:true},"",location.href);winnerModalStatePushed=true}
  document.getElementById("winner-first").focus();
 }
 if(e.target.id==="winner-close"||e.target.id==="winner-exit"||e.target.id==="winner-modal")closeWinnerModal();
});
window.addEventListener("popstate",function(){if(winnerModalStatePushed)closeWinnerModal(true)});
document.addEventListener("submit",function(e){if(e.target.id!=="old-number-form")return;e.preventDefault();var input=document.getElementById("old-number-input"),out=document.getElementById("old-number-result"),raw=input.value.trim();if(!/^\\d{1,4}$/.test(raw)){out.textContent="יש להזין מספר כרטיס תקין.";return}var cutoff=new Date();cutoff.setDate(cutoff.getDate()-30);var matches=(WIN.history||[]).filter(function(w){var dt=new Date(String(w.date||"")+"T12:00:00");return !isNaN(dt.getTime())&&dt>=cutoff&&Array.isArray(w.nums)&&w.nums.some(function(n){return String(n)===raw})});if(!matches.length){out.textContent="לא נמצאה זכייה במספר זה בחודש האחרון.";return}out.innerHTML=matches.map(function(w){return '<p><strong>נמצא!</strong> המספר הופיע בהגרלת פרשת '+esc(w.parsha||"")+' ('+esc(String(w.date||"").split("-").reverse().join("."))+')</p>'}).join("")});
document.getElementById("winner-form").addEventListener("submit",function(e){
 e.preventDefault();
 var first=document.getElementById("winner-first").value.trim();
 var last=document.getElementById("winner-last").value.trim();
 var msg=document.getElementById("winner-msg"),btn=document.getElementById("winner-submit");
 if(!selectedWinner||!first||!last)return;
 btn.disabled=true;msg.textContent="שומר פרטים…";
 fetch("/api/winners",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({number:selectedWinner,firstName:first,lastName:last})})
 .then(function(r){return r.json().then(function(d){if(!r.ok)throw new Error(d.error||"לא ניתן לשמור את הפרטים");return d})})
 .then(function(){
  winnerStatus[selectedWinner]=true;
  var st=document.querySelector('[data-status="'+selectedWinner+'"]'),bt=document.querySelector('[data-winner="'+selectedWinner+'"]');
  if(st){st.textContent="זוכה: "+first+" "+last;st.hidden=false;st.classList.add("done")}
  if(bt)bt.disabled=true;
  msg.textContent="הפרטים נשמרו בהצלחה";
  closeWinnerModal();showWinnerCongrats();
 })
 .catch(function(err){msg.textContent=err.message||"אירעה שגיאה, נסו שוב"})
 .finally(function(){btn.disabled=false});
});

function winHtml(){return '<div class="panel win"><svg class="trophy" viewBox="0 0 200 220" aria-hidden="true"><defs><linearGradient id="g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset=".45" stop-color="#f3c64b"/><stop offset="1" stop-color="#a97806"/></linearGradient><linearGradient id="g2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7dc6f"/><stop offset="1" stop-color="#8a6209"/></linearGradient></defs><path d="M52 40H26c0 40 14 62 40 68" fill="none" stroke="url(#g2)" stroke-width="10" stroke-linecap="round"/><path d="M148 40h26c0 40-14 62-40 68" fill="none" stroke="url(#g2)" stroke-width="10" stroke-linecap="round"/><path d="M52 30h96v52c0 36-22 62-48 62S52 118 52 82z" fill="url(#g1)"/><rect x="46" y="22" width="108" height="16" rx="8" fill="url(#g2)"/><path d="M70 42h12v44c0 14 5 26 12 33-14-4-24-20-24-40z" fill="#fff" opacity=".4"/><path d="M100 60l8 17 19 2-14 13 4 19-17-10-17 10 4-19-14-13 19-2z" fill="#fff6d6" opacity=".92"/><path d="M90 143h20l6 22H84z" fill="url(#g2)"/><rect x="60" y="165" width="80" height="16" rx="5" fill="url(#g1)"/><rect x="46" y="181" width="108" height="20" rx="6" fill="url(#g2)"/><rect x="58" y="187" width="84" height="8" rx="3" fill="#fff" opacity=".18"/><path class="tw" d="M22 24l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#fff6c9"/><path class="tw tw2" d="M176 18l2.5 6.5 6.5 2.5-6.5 2.5-2.5 6.5-2.5-6.5-6.5-2.5 6.5-2.5z" fill="#fff6c9"/><path class="tw tw3" d="M170 120l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#fff6c9"/></svg><h3>הזוכים בהגרלה</h3><p class="winner-week">'+(WIN.wk?esc(WIN.wk):'של השבוע הקודם')+'</p>'+'<p class="sub">לחץ על המספר כדי לרשום זוכה</p>' +(WIN.nums.length?'<div class="wn">'+WIN.nums.map(function(n){return '<div class="winner-item"><button type="button" class="winner-num" data-winner="'+esc(n)+'">'+esc(n)+'</button><div class="winner-status" data-status="'+esc(n)+'">ממתין לזכייה</div></div>'}).join("")+'</div>':'<p class="sub">הזוכים יפורסמו בקרוב.</p>')+'<div class="old-number-search"><h4>בדיקת מספר כרטיס ישן</h4><form id="old-number-form"><input id="old-number-input" type="number" inputmode="numeric" min="0" max="9999" step="1" placeholder="הקלד מספר כרטיס" required><button type="submit" class="btn">בדיקה</button></form><div id="old-number-result" aria-live="polite"></div></div></div>'}
function winOld(){return '<div class="panel win"><svg viewBox="0 0 120 124" width="120" height="124" aria-hidden="true"><defs><linearGradient id="gg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7dc6f"/><stop offset="1" stop-color="#c9971c"/></linearGradient></defs><path d="M30 8h60v30c0 24-14 38-30 38S30 62 30 38z" fill="url(#gg)"/><path d="M30 16H12c0 22 8 34 22 36M90 16h18c0 22-8 34-22 36" fill="none" stroke="#c9971c" stroke-width="7" stroke-linecap="round"/><rect x="53" y="74" width="14" height="22" fill="#c9971c"/><rect x="36" y="96" width="48" height="12" rx="3" fill="url(#gg)"/><rect x="28" y="108" width="64" height="12" rx="3" fill="#8a6a12"/><path d="M60 20l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z" fill="#fff6c9"/></svg><h3>הזוכים בהגרלה של השבוע הקודם</h3>'+(WIN.wk?'<p class="stk">'+esc(WIN.wk)+'</p>':'')+(WIN.nums.length?'<div class="wn">'+WIN.nums.map(function(n){return '<span>'+esc(n)+'</span>'}).join("")+'</div>':'<p class="lead">הזוכים יפורסמו בקרוב.</p>')+'</div>'}
var NV={"100":1,"250":5,"over":10,"all":50},NC={1:["#8fc98e","#2d6a3a"],5:["#86bde0","#1b5a88"],10:["#e6bc72","#85571a"],50:["#cc92dc","#58277a"]};
function note(v){var c=NC[v]||NC[1];return '<svg viewBox="0 0 400 160" role="img" aria-label="'+v+' הרשקלים"><rect x="4" y="4" width="392" height="152" rx="14" fill="'+c[0]+'" stroke="'+c[1]+'" stroke-width="6"/><rect x="16" y="16" width="368" height="128" rx="8" fill="none" stroke="'+c[1]+'" stroke-width="2" stroke-dasharray="6 4"/><circle cx="92" cy="80" r="52" fill="'+c[1]+'" opacity=".22"/><text x="92" y="100" font-size="58" font-weight="700" text-anchor="middle" fill="'+c[1]+'">'+v+'</text><text x="260" y="76" font-size="36" font-weight="700" text-anchor="middle" fill="'+c[1]+'">הרשקל</text><text x="260" y="114" font-size="22" text-anchor="middle" fill="'+c[1]+'">הרש-שופ</text></svg>'}
function banHtml(k){var id=HOME.ban&&HOME.ban[k];return id?'<img src="'+A(id)+'" alt="">':note(NV[k]||1)}
var ADV=1;
var SNAP="";function cur(){return JSON.stringify({products:PRODUCTS,pages:PAGES,home:HOME,bull:BULL,winners:WIN})}function snap(){SNAP=cur()}
function dirty(){var b=document.getElementById("cnl");if(b)b.hidden=!SNAP||cur()===SNAP}
document.addEventListener("click",function(e){if(e.target.id!=="cnl"||!SNAP)return;var d=JSON.parse(SNAP);PRODUCTS=d.products;PAGES=d.pages;HOME=d.home;BULL=d.bull;WIN=d.winners||WIN;renderAdmin();render();amsg("השינויים בוטלו")});
["input","change","click"].forEach(function(n){document.addEventListener(n,function(){setTimeout(dirty,60)})});
var SHU=location.href.split("#")[0]+"#bulletin";
document.addEventListener("click",function(e){var t=e.target,m=document.getElementById("shm"),g=function(i){return document.getElementById(i)};if(!m)return;
if(t.dataset&&t.dataset.fb==="sharem"){var x=encodeURIComponent(SHU),w=encodeURIComponent("העלון השבועי של קהילת הרשקופ שול"),L=[["WhatsApp","https://wa.me/?text="+w+"%20"+x],["Telegram","https://t.me/share/url?url="+x+"&text="+w],["Facebook","https://www.facebook.com/sharer/sharer.php?u="+x],["X","https://twitter.com/intent/tweet?url="+x+"&text="+w],["LinkedIn","https://www.linkedin.com/sharing/share-offsite/?url="+x],["אימייל","mailto:?subject="+w+"&body="+x]];
g("shg").innerHTML=L.map(function(a){return '<a class="chip" target="_blank" rel="noopener" href="'+a[1]+'">'+a[0]+'</a>'}).join("")+'<button type="button" class="chip" id="shc">העתקת קישור</button>'+(navigator.share?'<button type="button" class="chip" id="shd">במכשיר…</button>':'');g("shmsg").textContent="";m.classList.add("show");return}
if(t.id==="shm"||t.id==="shx")m.classList.remove("show");
if(t.id==="shc"){if(navigator.clipboard)navigator.clipboard.writeText(SHU).then(function(){g("shmsg").textContent="הקישור הועתק"},function(){g("shmsg").textContent=SHU});else g("shmsg").textContent=SHU}
if(t.id==="shd")navigator.share({title:"עלון שבועי – הרשקופ שול",url:SHU}).catch(function(){})});
document.addEventListener("pointercancel",fbEnd);
document.addEventListener("input",function(e){if(e.target.id==="fbr"){FB=Math.max(0,+e.target.value-1);fbIdle()}});
document.addEventListener("keydown",function(e){if(!document.getElementById("fbs")||!document.getElementById("bulletin").classList.contains("on"))return;if(e.key==="ArrowLeft")fbShow(FB+1);if(e.key==="ArrowRight")fbShow(FB-1)});
function bullOld(){return BULL.length?BULL.map(function(f){return f.pdf?'<object class="bull" data="'+A(f.id)+'" type="application/pdf"><a class="btn" href="'+A(f.id)+'" target="_blank" rel="noopener">פתיחת העלון (PDF)</a></object>':'<img class="bull" src="'+A(f.id)+'" alt="עלון שבועי">'}).join(""):'<p class="lead">העלון יעלה בקרוב.</p>'}
function bullAdmin(){var p=PAGES.bulletin;return '<div class="panel"><h3>עלון שבועי</h3><input data-pg="bulletin" data-f="t" value="'+esc(p.t)+'" aria-label="כותרת"><p class="lead">העלו את העלון כתמונות (מומלץ, עמוד אחד לכל תמונה) או כקובץ PDF.</p>'+BULL.map(function(f,i){return '<div class="arow">'+(f.pdf?'<div class="ph">📄</div>':'<div class="ph"><img src="'+A(f.id)+'"></div>')+'<b>'+(i+1)+'</b><button class="btn alt" data-bdel="'+i+'">מחיקה</button></div>'}).join("")+'<label class="btn alt">+ הוספת קבצים<input type="file" accept="image/*,application/pdf" multiple data-bup hidden></label></div>'}
document.addEventListener("change",function(e){var t=e.target;if(!t.hasAttribute("data-bup"))return;amsg("מעלה…");Array.prototype.slice.call(t.files).reduce(function(pr,f){return pr.then(function(){var pdf=f.type==="application/pdf";return(pdf?Promise.resolve(f):shrink(f,2000)).then(function(b){return asset.upload(b)}).then(function(r){BULL.push({id:r.id,pdf:pdf})})})},Promise.resolve()).then(function(){amsg("הועלה. לחצו שמירה.");renderAdmin()}).catch(function(){amsg("ההעלאה נכשלה.");renderAdmin()})});
var PAGES={fathers:{t:"אבות ובנים",l:"לימוד משותף של אבות ובנים.",b:"מועד הלימוד: יום וזמן קבועים – מלאו כאן.\n\nהצטרפות: מוזמנים להגיע, אין צורך בהרשמה מראש."},bulletin:{t:"עלון שבועי – פרשת תולדות",l:"העלון האחרון של בית הכנסת.",b:"פרשת השבוע: דבר תורה קצר, הודעות וזמנים.\n\nהודעות: שמחות, שיעורים ואירועים קרובים."},links:{t:"הרש-קישורים",l:"קישורים שימושיים.",b:""},news:{t:"הודעות ועדכונים",l:"",b:"אין הודעות כרגע."}};
var HOME={v:2,hero:"379098887f35c7829d7c874b2af0a60a",btn:"הודעות ועדכונים",tiles:[{t:"הרש-שופ",h:"#shop-all",img:"c3bcfa582c74dd293be993a88e1a16b4"},{t:"אבות ובנים",h:"#fathers",img:"fa5a6ed53289eac37086f53cbdc4406d"},{t:"עלון שבועי",h:"#bulletin",img:"55bee9a3b584d3d62859d68c6830237e"},{t:"הרש-קישורים",h:"#links",img:"37e9afa59d40a1fad4735f21fc899741"}]};
function stk(x){if(x.s==null||x.s==="")return "";if(x.s>0)return '<div class="stk">כמות במלאי: '+x.s+'</div>';return '<div class="stockout-wrap"><div class="stk out">אזל מהמלאי</div><button type="button" class="stock-request-btn" data-stock-request="'+esc(x.id)+'" data-stock-name="'+esc(x.n)+'">בקשת חידוש מלאי</button></div>'}
function em(s){return esc(s).replace(/\*([^*\n]+)\*/g,"<strong>$1</strong>")}
function ruleBody(s){return String(s||"").split("\n").map(function(l){return l.trim()?'<p>'+em(l)+'</p>':''}).join("")}
function ruleCard(title,body){return '<details class="panel rules-panel"><summary>'+em(title.replace(/\\*$/,""))+'</summary><div class="rules-content">'+ruleBody(body)+'</div></details>'}
function relinkPushAfterGoogleLogin(){
 if(!("serviceWorker" in navigator)||!("PushManager" in window))return Promise.resolve();
 return Promise.race([navigator.serviceWorker.ready,new Promise(function(resolve){setTimeout(function(){resolve(null)},5000)})])
  .then(function(reg){if(!reg)return null;return reg.pushManager.getSubscription()})
  .then(function(sub){if(!sub)return null;return fetch("/api/push/subscribe",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"get",endpoint:sub.endpoint})}).then(function(r){return r.json().catch(function(){return {}})})})
  .catch(function(){return null});
}
function updateGoogleHeaderState(authenticated){window.HSShopGoogleAuthenticated=!!authenticated;var barTools=document.querySelector(".bar > div");if(barTools){if(authenticated){var fallback=document.getElementById("hs-google-official-fallback");if(fallback)fallback.remove();}}document.querySelectorAll(".birthday-cta").forEach(function(el){el.classList.toggle("is-google-authenticated",!!authenticated)});if(document.getElementById("shopgrid")&&typeof render==="function")render();var b=document.getElementById("hs-google-header-btn");if(!b)return;b.dataset.authenticated=authenticated?"true":"false";var mark=b.querySelector(".hs-google-state");if(mark)mark.textContent=authenticated?"✓":"×";b.setAttribute("aria-label",authenticated?"חשבון Google מחובר":"התחברות באמצעות Google");b.title=authenticated?"חשבון Google מחובר":"התחברות באמצעות Google";}
var googleSetupStarted=false,googleSetupReady=false,googleLoginRequested=false;
function showGoogleLoginFallback(reason){
  if(window.HSShopGoogleAuthenticated===true)return;
  var existing=document.getElementById("hs-google-official-fallback");
  if(existing){existing.classList.add("show");return}
  var panel=document.createElement("div");
  panel.id="hs-google-official-fallback";
  panel.setAttribute("role","dialog");
  panel.setAttribute("aria-modal","true");
  panel.setAttribute("aria-label","התחברות באמצעות Google");
  panel.style.cssText="position:fixed;inset:0;z-index:100001;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.58);padding:12px 12px calc(env(safe-area-inset-bottom) + 12px);box-sizing:border-box;direction:rtl;visibility:hidden;opacity:0;transition:opacity .12s ease";
  var sheet=document.createElement("div");
  sheet.style.cssText="position:relative;width:min(100%,420px);box-sizing:border-box;padding:22px 18px 20px;background:#111827;color:#fff;border:1px solid rgba(214,168,75,.55);border-radius:20px;box-shadow:0 14px 44px rgba(0,0,0,.45);text-align:center";
  var close=document.createElement("button");
  close.type="button";close.textContent="×";close.setAttribute("aria-label","סגירה");
  close.style.cssText="position:absolute;top:8px;left:12px;width:34px;height:34px;border:0;border-radius:50%;background:rgba(255,255,255,.1);color:#fff;font-size:25px;line-height:1;cursor:pointer";
  var title=document.createElement("div");
  title.textContent="התחברות לחשבון";
  title.style.cssText="font-size:20px;font-weight:800;color:#e2bd69;margin:0 30px 8px";
  var description=document.createElement("div");
  description.textContent="להמשך מהיר, התחבר באמצעות חשבון Google";
  description.style.cssText="font-size:14px;color:#e5e7eb;margin:0 0 18px";
  var mount=document.createElement("div");
  mount.style.cssText="display:flex;align-items:center;justify-content:center;width:100%;height:48px;min-height:48px;overflow:hidden;direction:ltr;opacity:0;transition:opacity .12s ease";
  var buttonRevealTimer=null,buttonObserver=null;
  function revealGoogleButton(){
    if(buttonRevealTimer){clearTimeout(buttonRevealTimer);buttonRevealTimer=null}
    if(buttonObserver){buttonObserver.disconnect();buttonObserver=null}
    mount.style.opacity="1";
  }
  function waitForGoogleButton(){
    var frame=mount.querySelector("iframe");
    if(frame){
      frame.addEventListener("load",revealGoogleButton,{once:true});
      buttonRevealTimer=setTimeout(revealGoogleButton,1400);
    }else if(window.MutationObserver){
      buttonObserver=new MutationObserver(function(){
        var loadedFrame=mount.querySelector("iframe");
        if(loadedFrame){
          buttonObserver.disconnect();buttonObserver=null;
          loadedFrame.addEventListener("load",revealGoogleButton,{once:true});
          buttonRevealTimer=setTimeout(revealGoogleButton,1400);
        }
      });
      buttonObserver.observe(mount,{childList:true,subtree:true});
      buttonRevealTimer=setTimeout(revealGoogleButton,1800);
    }else{
      buttonRevealTimer=setTimeout(revealGoogleButton,700);
    }
  }
  var status=document.createElement("div");
  status.textContent="טוען אפשרות התחברות…";
  status.style.cssText="height:16px;min-height:16px;overflow:hidden;font-size:12px;line-height:16px;color:#cbd5e1;margin-top:8px";
  function closePanel(){panel.classList.remove("show");panel.remove();document.removeEventListener("keydown",onKey)}
  function onKey(e){if(e.key==="Escape")closePanel()}
  close.addEventListener("click",closePanel);
  panel.addEventListener("click",function(e){if(e.target===panel)closePanel()});
  sheet.appendChild(close);sheet.appendChild(title);sheet.appendChild(description);sheet.appendChild(mount);sheet.appendChild(status);panel.appendChild(sheet);document.body.appendChild(panel);
  document.addEventListener("keydown",onKey);
  function revealPanel(){requestAnimationFrame(function(){if(!document.getElementById("hs-google-official-fallback"))return;panel.style.visibility="visible";panel.style.opacity="1"})}
  function renderOfficialButton(){
    if(!document.getElementById("hs-google-official-fallback"))return;
    if(!window.google||!google.accounts||!google.accounts.id||typeof google.accounts.id.renderButton!=="function"){
      status.textContent="שירות Google עדיין נטען…";
      return false;
    }
    try{
      mount.innerHTML="";
      google.accounts.id.renderButton(mount,{type:"standard",theme:"filled_blue",size:"large",text:"signin_with",shape:"pill",width:Math.min(320,Math.max(220,window.innerWidth-76)),logo_alignment:"left"});
      status.textContent="";
      waitForGoogleButton();
      return true;
    }catch(error){
      console.error("Google official button render failed:",error);
      status.textContent="לא ניתן לטעון את כפתור Google. סגור ונסה שוב.";
      return false;
    }
  }
  var buttonReady=renderOfficialButton();
  revealPanel();
  if(!buttonReady){
    var script=document.querySelector('script[src*="accounts.google.com/gsi/client"]');
    if(script){
      script.addEventListener("load",renderOfficialButton,{once:true});
      script.addEventListener("error",function(){status.textContent="טעינת שירות Google נכשלה. בדוק את החיבור ונסה שוב."},{once:true});
    }
  }
}
function showGoogleOneTap(){
  if(!googleSetupReady||!window.google||!google.accounts||!google.accounts.id)return false;
  try{
    google.accounts.id.prompt(function(n){
      if(n&&(n.isNotDisplayed()||(n.isSkippedMoment&&n.isSkippedMoment())||(n.isDismissedMoment&&n.isDismissedMoment()))){
        var reason=n.getNotDisplayedReason?n.getNotDisplayedReason():(n.getSkippedReason?n.getSkippedReason():(n.getDismissedReason?n.getDismissedReason():""));
        console.warn("Google One Tap was not displayed:",reason);
        showGoogleLoginFallback(reason);
      }
    });
    return true;
  }catch(e){
    console.error("Google prompt failed:",e);
    showGoogleLoginFallback();
    return true;
  }
}
window.HSQuickGoogleLogin=function(){
  if(window.HSShopGoogleAuthenticated===true)return;
  if(googleSetupReady){showGoogleLoginFallback("manual");return;}
  googleLoginRequested=true;
  if(!googleSetupStarted)setupLinksGoogle();
};
function setupLinksGoogle(){
  var adminTools=document.getElementById("links-admin-tools"),adminNav=document.getElementById("admin-nav-link");
  if(googleSetupStarted){
    fetch("/api/family/auth/session",{credentials:"same-origin",cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("session");return r.json()}).then(function(s){
      updateGoogleHeaderState(!!s.authenticated);
      if(adminTools)adminTools.hidden=!(s.authenticated&&s.role==="ADMIN");
      if(adminNav)adminNav.hidden=!(s.authenticated&&s.role==="ADMIN");
    }).catch(function(){});
    return;
  }
  googleSetupStarted=true;
  Promise.all([
    fetch("/api/family/auth/session",{credentials:"same-origin",cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("session");return r.json()}),
    fetch("/api/family/auth/config",{credentials:"same-origin",cache:"no-store"}).then(function(r){return r.json().catch(function(){return {}}).then(function(d){if(!r.ok||!d.clientId||!d.nonce){var e=new Error(d.error||"לא התקבלו הגדרות התחברות מ-Google");if(d.code)e.message+=" | קוד אבחון: "+d.code;throw e}return d})})
  ]).then(function(results){
    var s=results[0],c=results[1],authenticated=!!s.authenticated;
    updateGoogleHeaderState(authenticated);
    var isAdmin=authenticated&&s.role==="ADMIN";
    if(adminTools)adminTools.hidden=!isAdmin;
    if(adminNav)adminNav.hidden=!isAdmin;
    if(authenticated)return;
    if(!c.clientId||!c.nonce)throw new Error("לא התקבלו הגדרות התחברות מ-Google");
    function initialize(){
      if(googleSetupReady)return;
      if(!window.google||!google.accounts||!google.accounts.id){
        var script=document.querySelector('script[src*="accounts.google.com/gsi/client"]');
        if(script){
          script.addEventListener("load",initialize,{once:true});
          script.addEventListener("error",function(){googleSetupStarted=false;showGoogleAuthError("טעינת שירות ההזדהות של Google נכשלה. בדוק את החיבור ונסה שוב.")},{once:true});
        }
        return;
      }
      google.accounts.id.initialize({client_id:c.clientId,nonce:c.nonce,auto_select:true,callback:function(x){
        fetch("/api/family/auth/google",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({credential:x.credential,nonce:c.nonce})})
          .then(function(r){return r.json().then(function(d){if(!r.ok){var message=d.error||"ההתחברות נכשלה";if(d.code)message+=" | קוד אבחון: "+d.code;throw Error(message)}return d})})
          .then(function(d){document.documentElement.classList.add("app-loading");var authPanel=document.getElementById("hs-google-official-fallback");if(authPanel)authPanel.remove();return relinkPushAfterGoogleLogin().then(function(){return d})})
          .then(function(d){if(d.role!=="ADMIN")return;return fetch("/api/family/admin/normalize-imported",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:"{}"}).then(function(r){if(!r.ok)throw Error("ההתחברות הצליחה, אך סנכרון אנשי הקשר דורש בדיקת מנהל")})})
          .then(function(){return new Promise(function(resolve){requestAnimationFrame(function(){requestAnimationFrame(function(){setTimeout(resolve,700)})})})}).then(function(){location.reload()}).catch(function(err){document.documentElement.classList.remove("app-loading");console.error("Google sign-in failed:",err);var msg=String(err&&err.message||"");if(/חבר.?קהילה|לא אושר|אינו מאושר|not.?community|not.?approved/i.test(msg)){showCommunityApprovalModal()}else{showGoogleAuthError(msg||"ההתחברות נכשלה")}});
      }});
      googleSetupReady=true;
      if(googleLoginRequested||window.HSGoogleQuickPrompt){
        googleLoginRequested=false;
        showGoogleLoginFallback("manual");
        window.HSGoogleQuickPrompt=false;
      }
    }
    initialize();
  }).catch(function(err){
    googleSetupStarted=false;
    googleSetupReady=false;
    if(adminTools)adminTools.hidden=true;
    if(adminNav)adminNav.hidden=true;
    console.error("Google session/config initialization failed:",err);
    if(googleLoginRequested)showGoogleAuthError(err&&err.message?err.message:"לא ניתן להכין את ההזדהות של Google כרגע. אפשר ללחוץ שוב כדי לנסות מחדש.");
  });
}
setupLinksGoogle();
document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest(".birthday-cta");if(!a)return;e.preventDefault();if(a.dataset.checking==="1")return;a.dataset.checking="1";fetch("/api/family/auth/session",{credentials:"same-origin",cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("session");return r.json()}).then(function(d){if(d&&d.authenticated){location.href=a.id==="family-profile-link"?"./family.html":a.id==="family-donations-link"?"./family-donations.html?rev=3":a.id==="whatsapp-group-link"?a.href:"./birthdays.html";return}showBirthdayToast()}).catch(showBirthdayToast).finally(function(){a.dataset.checking="0"})});
function showCommunityApprovalModal(){var id="community-approval-modal",old=document.getElementById(id);if(old)old.remove();var msg="שלום דניאל,\nאני מעוניין/ת להירשם כחבר קהילה ולקבל גישה לחנות ההרשקלים ולאזור האישי באתר הרשקופ שול.\n\nלצורך הרישום יש למלא את הנתונים הבאים:\n*שם מלא:*\n*כתובת מייל:*\n*מתפלל קבוע:* כן/לא\n*בעל הוראת קבע:* כן/לא";var url="https://wa.me/972586796770?text="+encodeURIComponent(msg);var m=document.createElement("div");m.id=id;m.className="community-approval-overlay";m.setAttribute("role","dialog");m.setAttribute("aria-modal","true");m.setAttribute("aria-labelledby","community-approval-title");m.innerHTML='<div class="community-approval-box"><button type="button" class="community-approval-close" aria-label="סגירה">×</button><h2 id="community-approval-title">חשבון Google לא אושר כחבר קהילה</h2><p>הגישה לאזור האישי באתר מיועדת לחברי קהילה שאושרו ונרשמו ברשימת אנשי הקשר</p><p class="community-approval-note">במידה והינך חבר/ת קהילה יש ליצור קשר עם דניאל להוספת המייל לרשימת הקהילה</p><p class="community-approval-note">נשות הקהילה יכולות להירשם גם באמצעות הוספת המייל ע"י הבעל בדף ניהול המשפחה</p><a class="community-approval-whatsapp" href="'+url+'" target="_blank" rel="noopener">שליחת בקשת הוספה לקהילה</a></div>';document.body.appendChild(m);function close(){m.remove()}m.querySelector(".community-approval-close").addEventListener("click",close);m.addEventListener("click",function(e){if(e.target===m)close()});}function showGoogleAuthError(message){
  var id="google-auth-error-modal",old=document.getElementById(id);if(old)old.remove();
  var overlay=document.createElement("div");overlay.id=id;overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");overlay.setAttribute("aria-labelledby","google-auth-error-title");
  overlay.style.cssText="position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:18px;direction:rtl";
  var panel=document.createElement("div");panel.style.cssText="width:min(100%,520px);max-height:90vh;overflow:auto;background:#fff;color:#172033;border-radius:16px;padding:22px;box-shadow:0 18px 60px rgba(0,0,0,.35);font-family:inherit";
  var title=document.createElement("h2");title.id="google-auth-error-title";title.textContent="לא ניתן להתחבר לחשבון Google";title.style.cssText="margin:0 0 12px;font-size:21px";
  var intro=document.createElement("p");intro.textContent="פרטי השגיאה נשארים כאן עד לסגירת החלונית. אפשר לסמן ולהעתיק אותם או להשתמש בכפתור ההעתקה.";intro.style.cssText="line-height:1.6;margin:0 0 12px";
  var details=document.createElement("textarea");details.readOnly=true;details.value=String(message||"ההתחברות נכשלה");details.setAttribute("aria-label","קוד ופרטי השגיאה");details.style.cssText="display:block;box-sizing:border-box;width:100%;min-height:110px;resize:vertical;padding:12px;border:1px solid #9aa5b5;border-radius:9px;background:#f5f7fa;color:#111;font:15px/1.6 monospace;direction:ltr;text-align:left;user-select:text;-webkit-user-select:text";
  var actions=document.createElement("div");actions.style.cssText="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px";
  var copy=document.createElement("button");copy.type="button";copy.textContent="העתקת קוד שגיאה";copy.style.cssText="border:0;border-radius:9px;padding:12px 18px;background:#173f68;color:#fff;font:inherit;font-weight:700;cursor:pointer";
  var close=document.createElement("button");close.type="button";close.textContent="סגירה";close.style.cssText="border:1px solid #9aa5b5;border-radius:9px;padding:12px 18px;background:#fff;color:#172033;font:inherit;cursor:pointer";
  copy.addEventListener("click",function(){details.focus();details.select();details.setSelectionRange(0,details.value.length);if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(details.value).then(function(){copy.textContent="הועתק ✓"},function(){try{document.execCommand("copy");copy.textContent="הועתק ✓"}catch(e){copy.textContent="סמן והעתק את הטקסט"}})}else{try{var ok=document.execCommand("copy");copy.textContent=ok?"הועתק ✓":"סמן והעתק את הטקסט"}catch(e){copy.textContent="סמן והעתק את הטקסט"}}});
  close.addEventListener("click",function(){overlay.remove()});
  actions.appendChild(copy);actions.appendChild(close);panel.appendChild(title);panel.appendChild(intro);panel.appendChild(details);panel.appendChild(actions);overlay.appendChild(panel);document.body.appendChild(overlay);
  details.focus();details.select();
}
function showBirthdayToast(message){var t=document.getElementById("birthday-toast");if(!t){t=document.createElement("div");t.id="birthday-toast";t.className="birthday-toast";t.setAttribute("role","status");t.setAttribute("aria-live","polite");document.body.appendChild(t)}t.textContent=message||"נדרשת התחברות לצפייה בדף";t.classList.add("show");clearTimeout(t._hideTimer);t._hideTimer=setTimeout(function(){t.classList.remove("show")},3200)}
function pageRender(k){var p=PAGES[k];if(k==="fathers")setTimeout(refreshWinnerStatus,0);if(k==="bulletin"){var pt=String(p.t).split(" – ");document.getElementById(k).innerHTML='<div class="bh"><h1>'+em(pt[0])+'</h1>'+(pt[1]?'<span class="bp">'+em(pt.slice(1).join(" – "))+'</span>':'')+'</div>'+bullHtml()+(cloud?'<p><button class="btn alt" data-edit="bulletin">✏ עריכת העלון</button></p>':'');fbInit();return}
if(k==="news"){var sections=String(p.b||"").split(/\n\s*\n/).filter(Boolean),fathers=String(PAGES.fathers&&PAGES.fathers.b||"");var category1=sections[0]||"",category2=sections[1]||"",heading=function(s){var first=String(s).split("\n")[0]||"";return first.trim().replace(/^\*|\*$/g,"").trim()},body=function(s){return String(s).split("\n").slice(1).join("\n")};document.getElementById(k).innerHTML='<h1>'+em(p.t)+'</h1>'+ruleCard((Array.isArray(p.ruleTitles)?p.ruleTitles[0]:null)||heading(category1),(Array.isArray(p.ruleBodies)?p.ruleBodies[0]:null)??body(category1))+ruleCard((Array.isArray(p.ruleTitles)?p.ruleTitles[1]:null)||heading(category2),(Array.isArray(p.ruleBodies)?p.ruleBodies[1]:null)??body(category2))+ruleCard((Array.isArray(p.ruleTitles)?p.ruleTitles[2]:null)||"נהלי אבות ובנים",fathers)+(cloud?'<p><button class="btn alt" data-edit="news">✏ עריכת העמוד</button></p>':'');return}
var linkLines=String(p.b||"").split("\n");var waLine=linkLines.find(function(line){return /קישור לקבוצת הוואצאפ|קישור לקבוצת הווטסאפ|whatsapp/i.test(line)});var waMatch=waLine&&waLine.match(/^(.+?)\s*\|\s*(https?:\/\/\S+)$/);var blocks=linkLines.filter(function(line){return !/קישור לקבוצת הוואצאפ|קישור לקבוצת הווטסאפ|whatsapp/i.test(line)}).join("\n").split(/\n\s*\n/).filter(Boolean).map(function(s){return '<div class="panel">'+s.split("\n").map(function(l){var m=l.match(/^(.+?)\s*\|\s*(https?:\/\/\S+)$/);return m?'<p><a class="lnk'+(lic(m[1],m[2])?' ic':'')+'" href="'+esc(m[2])+'" target="_blank" rel="noopener">'+lic(m[1],m[2])+em(m[1])+'</a></p>':'<p>'+em(l)+'</p>'}).join("")+'</div>'}).join("");if(k==="links"){var cake='<a class="birthday-cta" id="birthdays-link" href="./birthdays.html"><span class="cake" aria-hidden="true">🎂</span><span class="cta-copy">ימי הולדת בקהילה <span class="google-g" aria-label="Google">G</span></span></a>';
var waGroup=waMatch?'<a id="whatsapp-group-link" class="birthday-cta whatsapp-group-cta" href="'+esc(waMatch[2])+'">'+lic(waMatch[1],waMatch[2])+'<span class="cta-copy">קישור לקבוצת הוואצאפ</span><span class="google-g" aria-label="Google">G</span></a>':"";
var profile='<a id="family-profile-link" class="birthday-cta family-profile-cta" href="./family.html"><span class="cake" aria-hidden="true">👨‍👩‍👧‍👦</span><span class="cta-copy">ניהול פרטי המשפחה שלי <span class="google-g" aria-label="Google">G</span></span></a>';
var donationsLinkMarkup='<a id="family-donations-link" class="birthday-cta family-profile-cta" href="./family-donations.html?rev=2"><span class="cake" aria-hidden="true">📊</span><span class="cta-copy">תרומות והתחייבויות</span><span class="google-g" aria-label="Google">G</span></a>';

var adminTools='<section id="links-admin-tools" class="links-admin-tools" hidden><h2>כלים למנהלים</h2><a class="admin-action" href="./aliyot.html">רשימת העולים לתורה 📖</a><a class="admin-action" href="./donations-admin.html">כלל התרומות וההתחייבויות 📊</a><a class="admin-action" href="./family-admin.html">ניהול משפחות והרשאות 👨‍👩‍👧‍👦</a><a class="admin-action" href="./yahrzeits.html">ניהול האזכרות 🕯️</a><a class="admin-action" href="./audit.html">היסטוריית השינויים 🕒</a><a class="admin-action" href="https://forms.fillout.com/t/5b8TUBW4Eius" target="_blank" rel="noopener">טופס הוצאות 💰</a><a class="admin-action" href="./api/family/admin/export">ייצוא נתוני הקהילה 📥</a></section>';
document.getElementById(k).innerHTML='<h1>'+em(p.t)+'</h1>'+(p.l?'<p class="lead">'+em(p.l)+'</p>':'')+blocks+waGroup+cake+profile+donationsLinkMarkup+adminTools+(cloud?'<p><button class="btn alt" data-edit="'+k+'">✏ עריכת העמוד</button></p>':'')+'';setupLinksGoogle();return}document.getElementById(k).innerHTML='<h1>'+em(p.t)+'</h1>'+(k==="fathers"?winHtml():'')+(p.l?'<p class="lead">'+em(p.l)+'</p>':'')+(k==="fathers"?'':blocks)+(cloud?'<p><button class="btn alt" data-edit="'+k+'">✏ עריכת העמוד</button></p>':'')}
function lic(l,u){var s=l+" "+u,a='<svg class="li" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
if(/whatsapp|wa\.me|וואצאפ|וואטסאפ|ווצאפ|ווטסאפ/i.test(s))return '<svg class="li" viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="#25D366" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2z"/><path fill="#fff" d="M16.6 14.2c-.2-.1-1.3-.6-1.5-.7-.2-.1-.4-.1-.5.1l-.7.9c-.1.2-.3.2-.5.1a6.1 6.1 0 0 1-3-2.6c-.2-.4.2-.4.6-1.2.1-.1 0-.3 0-.4l-.7-1.6c-.2-.4-.4-.4-.5-.4h-.4c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 1.9s.8 2.2.9 2.3c.1.2 1.6 2.5 4 3.5 1.5.6 2 .7 2.7.6.4-.1 1.3-.5 1.5-1.1.2-.5.2-1 .1-1.1-.1-.1-.2-.1-.4-.2z"/></svg>';
if(/תשלום|אשראי|תרומ/.test(l))return '<svg class="li" viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><rect x="2.5" y="4.5" width="19" height="15" rx="3" fill="#2563eb"/><path d="M3 9h18" stroke="#bfdbfe" stroke-width="2"/><rect x="5" y="13" width="6" height="3" rx="1" fill="#dbeafe"/><circle cx="17.2" cy="15.3" r="3.1" fill="#facc15"/><path d="M17.2 13.6v3.4m-1.1-2.5h2.1" stroke="#854d0e" stroke-width=".8" stroke-linecap="round"/></svg>';
if(/\/forms\/|טופס|עדכון/.test(s))return a+'<rect x="5" y="4" width="14" height="17" rx="2.5"/><path d="M9 4h6v3H9z"/><path d="M8.5 12h7M8.5 16h5"/></svg>';
return""}
function pgAnim(k){var e=document.getElementById(k);if(!e||!e.animate||(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches))return;e.animate([{opacity:0},{opacity:1}],{duration:180,easing:"ease-out"})}
function cleanParshaTitle(value){return String(value||"").normalize("NFC").replace(/\p{M}/gu,"").replace(/^(?:\s*פרשת\s*)+/u,"").trim()}
function homeParshaText(){if(HOME_PARASHA)return "פרשת "+cleanParshaTitle(HOME_PARASHA);var title=String(PAGES.bulletin&&PAGES.bulletin.t||"");var match=title.match(/פרשת\s+(.+)$/u);return match?"פרשת "+cleanParshaTitle(match[1]):"פרשת השבוע"}
function loadHomeParsha(){var parts=new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Jerusalem",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date()),date={};parts.forEach(function(p){if(p.type!=="literal")date[p.type]=p.value});var day=Date.UTC(Number(date.year),Number(date.month)-1,Number(date.day)),weekday=new Date(day).getUTCDay(),untilShabbat=(6-weekday+7)%7,shabbat=new Date(day+untilShabbat*86400000).toISOString().slice(0,10),params=new URLSearchParams({v:"1",cfg:"json",start:shabbat,end:shabbat,s:"on",i:"on",lg:"he"});return fetch("https://www.hebcal.com/hebcal?"+params.toString(),{cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("Hebcal request failed");return r.json()}).then(function(data){var event=(data.items||[]).filter(function(item){return item.category==="parashat"})[0];if(!event||!event.title)throw new Error("Parsha not found");HOME_PARASHA=cleanParshaTitle(event.title);var label=document.getElementById("home-parsha");if(label)label.textContent=homeParshaText()}).catch(function(error){console.warn("Using saved bulletin parsha fallback:",error)})}
function homeRender(){
HOME.tiles.forEach(function(tile){if(HOME_TILE_IMAGES[tile.h])tile.img=HOME_TILE_IMAGES[tile.h]});
document.getElementById("hero").innerHTML=HOME.hero?'<img src="'+A(HOME.hero)+'" alt="הרשקופ שול">':'<h1>הרשקופ שול</h1>';
document.getElementById("tiles").innerHTML=HOME.tiles.map(function(x){
var isBulletin=x.h==="#bulletin",imageUrl=HOME_TILE_IMAGES[x.h]||"";
 return '<a class="tile" href="'+x.h+'"><div class="tile-visual"><img src="'+imageUrl+'" alt="'+esc(x.t)+'">'+(isBulletin?'<span class="tile-parsha" id="home-parsha" aria-live="polite">'+esc(homeParshaText())+'</span>':'')+'<span class="tile-fx" aria-hidden="true"><i class="s1"></i><i class="s2"></i><i class="s3"></i><i class="s4"></i><i class="s5"></i><i class="s6"></i></span></div></a><hr>'
}).join("");
document.getElementById("newsbtn").textContent=HOME.btn;
if(cloud)document.getElementById("tiles").insertAdjacentHTML("beforeend",'<button class="btn alt" data-edit="home">✏ עריכת עמוד הבית</button>')
}
function TABS(){document.getElementById("atabs").innerHTML=[["p","מוצרים"],["h","עמוד הבית"],["g","דפים"]].map(function(x){return '<button class="chip'+(tab===x[0]?' on':'')+'" data-tab="'+x[0]+'">'+x[1]+'</button>'}).join("");document.getElementById("addp").hidden=tab!=="p";dirty()}
function homeAdmin(){var im=function(i){return '<div class="ph">'+(i?'<img src="'+A(i)+'">':'')+'</div>'};return '<div class="panel arow">'+im(HOME.hero)+'<b>תמונת כותרת</b><label class="btn alt">החלפה<input type="file" accept="image/*" data-up="hero" hidden></label></div>'+HOME.tiles.map(function(x,i){return '<div class="panel arow">'+im(x.img)+'<input data-ti="'+i+'" value="'+esc(x.t)+'" aria-label="כותרת"><label class="btn alt">החלפת תמונה<input type="file" accept="image/*" data-up="'+i+'" hidden></label></div>'}).join("")+'<div class="panel arow"><b>טקסט הכפתור</b><input data-hb value="'+esc(HOME.btn)+'"></div>'+Object.keys(NV).map(function(k){return '<div class="panel arow"><div class="ph">'+(HOME.ban&&HOME.ban[k]?'<img src="'+A(HOME.ban[k])+'">':'')+'</div><b>באנר: '+TIERS[k]+'</b><label class="btn alt">החלפה<input type="file" accept="image/*" data-up="b:'+k+'" hidden></label></div>'}).join("")}
function pagesAdmin(){return (ek?[ek]:Object.keys(PAGES)).map(function(k){var p=PAGES[k];if(k==="bulletin")return bullAdmin();return '<div class="panel"><h3>'+esc(p.t)+'</h3><input data-pg="'+k+'" data-f="t" value="'+esc(p.t)+'" aria-label="כותרת"><input data-pg="'+k+'" data-f="l" value="'+esc(p.l)+'" aria-label="משפט פתיחה"><textarea rows="6" data-pg="'+k+'" data-f="b" aria-label="תוכן">'+esc(p.b)+'</textarea></div>'}).join("")+'<p class="lead">שורה בצורה: טקסט | https://... הופכת לקישור. שורה ריקה מפרידה בין פסקאות. טקסט בין כוכביות, למשל *כך*, יודגש.</p>'}
document.addEventListener("input",function(e){var t=e.target,d=t.dataset;if(d.pg)PAGES[d.pg][d.f]=t.value;else if(d.ti!=null)HOME.tiles[d.ti].t=t.value;else if(t.hasAttribute("data-hb"))HOME.btn=t.value});
document.addEventListener("change",function(e){var t=e.target,u=t.dataset.up;if(u==null||!t.files[0])return;amsg("מעלה…");shrink(t.files[0],1400).then(function(b){return asset.upload(b)}).then(function(r){if(u==="hero")HOME.hero=r.id;else if(String(u).indexOf("b:")===0){HOME.ban=HOME.ban||{};HOME.ban[u.slice(2)]=r.id}else HOME.tiles[u].img=r.id;amsg("הועלה. לחצו שמירה.");renderAdmin()}).catch(function(){amsg("ההעלאה נכשלה.")})});
document.addEventListener("click",function(e){var t=e.target.closest&&e.target.closest("#burger");if(t){var h=document.querySelector("header"),open=!h.classList.contains("open");h.classList.toggle("open",open);document.body.classList.toggle("menu-open",open);document.documentElement.classList.toggle("menu-open",open);document.getElementById("menu-backdrop").classList.toggle("show",open);t.setAttribute("aria-expanded",open?"true":"false");t.setAttribute("aria-label",open?"סגירת תפריט":"פתיחת תפריט");return;}t=e.target;if(t.dataset.bdel!=null){BULL.splice(+t.dataset.bdel,1);renderAdmin()}if(t.dataset.tab){tab=t.dataset.tab;ek=null;renderAdmin()}if(t.dataset.edit){var q=t.dataset.edit;ek=(q==="home"||q==="shop")?null:q;tab=q==="home"?"h":q==="shop"?"p":"g";if(location.hash==="#admin")renderAdmin();else location.hash="#admin"}});
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
function pic(x){var urls=Array.isArray(x.imgs)&&x.imgs.length?x.imgs:(x.img?[x.img]:[]);if(!urls.length)return x.e||"🎁";function src(v){return String(v).indexOf("http")===0||String(v).charAt(0)==="/"?v:A(v)}var h='<div class="product-gallery" data-gallery>';urls.forEach(function(u,i){h+='<img class="product-photo'+(i===0?" active":"")+'" src="'+esc(src(u))+'" alt="'+esc(x.n)+'" loading="lazy">'});if(urls.length>1){h+='<button type="button" class="gallery-step prev" data-gallery-step="-1" aria-label="תמונה קודמת">›</button><button type="button" class="gallery-step next" data-gallery-step="1" aria-label="תמונה הבאה">‹</button><div class="gallery-dots">';urls.forEach(function(u,i){h+='<button type="button" data-gallery-index="'+i+'" class="'+(i===0?"active":"")+'" aria-label="תמונה '+(i+1)+'"></button>'});h+='</div>'}return h+'</div>'}
function orderText(){var items=[],sum=0;PRODUCTS.forEach(function(x){var q=cart[x.id]||0;if(q){items.push(x.n+" × "+q+" = "+(q*discountedPrice(x.p))+" הרשקלים"+(isDiscountEligible(x.p)?" (מחיר לפני הנחה: "+(q*x.p)+", הנחה: "+GLOBAL_DISCOUNT+"%)":""));sum+=q*discountedPrice(x.p)}});sum=Math.floor(sum);var msg="*הזמנת הרש-שופ*\n*מוצרים:*\n"+items.join("\n\n")+"\n\n*סה״כ:*\n"+sum;var name=document.getElementById("nm").value.trim(),notes=document.getElementById("nt").value.trim();if(name)msg+="\n\n*שם:*\n"+name;if(notes)msg+="\n\n*הערות:*\n"+notes;return msg}
function renderAdmin(){var el=document.getElementById("alist");if(!cloud){el.innerHTML="<p>אין הרשאת ניהול.</p>";return}
TABS();document.getElementById("savep").hidden=tab==="p";document.getElementById("addp").hidden=true;if(tab!=="p"){el.innerHTML=tab==="h"?homeAdmin():pagesAdmin();return}
el.innerHTML='<div class="panel"><h3>ניהול המוצרים מתבצע במערכת האתר</h3><p>עדכוני שם, מחיר, מלאי, תמונה ותגיות יופיעו באתר לאחר רענון הנתונים.</p><a class="btn" href="./admin.html">פתיחת ממשק ניהול המוצרים</a><p class="lead">מספר מוצרים במאגר: '+PRODUCTS.length+'</p></div>'+PRODUCTS.map(function(x){return '<div class="panel arow"><div class="ph">'+pic(x)+'</div><div><b>'+esc(x.n)+'</b><div class="lead">'+x.p+' הרשקלים · מלאי: '+(x.s==null?"לא מוגדר":x.s)+'</div></div></div>'}).join("")}
function shrink(f,m){return createImageBitmap(f).then(function(b){var s=Math.min(1,(m||700)/Math.max(b.width,b.height)),c=document.createElement("canvas");c.width=Math.round(b.width*s);c.height=Math.round(b.height*s);c.getContext("2d").drawImage(b,0,0,c.width,c.height);return new Promise(function(r,j){c.toBlob(function(x){x?r(x):j()},"image/jpeg",.85)})})}
function amsg(t){document.getElementById("amsg").textContent=t}
document.addEventListener("input",function(e){var t=e.target,i=t.dataset.i;if(i==null||t.type==="checkbox"||t.type==="file")return;PRODUCTS[i][t.dataset.k]=t.dataset.k==="p"?(Number(t.value)||0):t.dataset.k==="s"?(t.value===""?null:Math.max(0,Math.floor(Number(t.value)||0))):t.value});
document.addEventListener("change",function(e){var t=e.target,i=t.dataset.i;if(i==null)return;
if(t.type==="checkbox"){PRODUCTS[i][t.dataset.k]=t.checked}
else if(t.type==="file"&&t.files[0]){amsg("מעלה תמונה…");shrink(t.files[0]).then(function(b){return asset.upload(b)}).then(function(r){PRODUCTS[i].img=r.id;amsg("התמונה הועלתה. לחצו שמירה.");renderAdmin()}).catch(function(){amsg("העלאת התמונה נכשלה.")})}});
document.addEventListener("click",function(e){var t=e.target;
if(t.id==="adm")location.hash="#admin";
if(t.id==="addp"){PRODUCTS.push({id:Date.now(),n:"מוצר חדש",p:50,e:"🎁"});renderAdmin()}
if(t.dataset.del!=null){PRODUCTS.splice(+t.dataset.del,1);renderAdmin()}
if(t.id==="wa"){
 e.preventDefault();
 var nameField=document.getElementById("nm");
 if(!nameField.value.trim()){
  nameField.setCustomValidity("יש להזין שם ושם משפחה.");
  nameField.reportValidity();
  nameField.focus();
  return;
 }
 nameField.setCustomValidity("");
 var waTab=window.open("about:blank","_blank");
 if(!waTab){document.getElementById("msg").textContent="אפשר פתיחת WhatsApp רק לאחר אישור חלונות קופצים בדפדפן.";return}
 var chosen=PRODUCTS.filter(function(x){return(cart[x.id]||0)>0}).map(function(x){return{productId:String(x.id),name:String(x.n),qty:Number(cart[x.id]),price:Number(discountedPrice(x.p))||0}});
 var requestId=(window.crypto&&crypto.randomUUID)?crypto.randomUUID():"req-"+Date.now()+"-"+Math.random().toString(36).slice(2,12);
 var orderName=document.getElementById("nm").value.trim(),orderNotes=document.getElementById("nt").value.trim();
 var msg=document.getElementById("msg");msg.textContent="שומר את הבקשה...";
 fetch("/api/order-requests",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:requestId,items:chosen,name:orderName,notes:orderNotes})})
 .then(function(r){return r.json().then(function(d){if(!r.ok)throw new Error(d.error||"שמירת הבקשה נכשלה");return d})})
 .then(function(){msg.textContent="הבקשה נשמרה. מעביר ל-WhatsApp...";waTab.location.href="https://wa.me/972586796770?text="+encodeURIComponent(orderText())})
 .catch(function(err){try{waTab.close()}catch(x){}msg.textContent="לא ניתן לשמור את הבקשה ולכן WhatsApp לא נפתח: "+err.message});
 return;
}
if(t.id==="savep"){amsg("שומר…");cloud.publish({"site.json":JSON.stringify({products:PRODUCTS,pages:PAGES,home:HOME,bull:BULL,winners:WIN,bv:1,bw:BW,pv:3,ad:ADV})}).then(function(){amsg("נשמר ✓");snap();dirty();render()},function(er){var c=er&&er.code;amsg(c==="not_writer"?"אין הרשאת עריכה.":c==="capability_disabled"?"השמירה לא זמינה בתצוגה הזו. פתחו את הדף מהחשבון שלכם.":"השמירה נכשלה, נסו שוב.")})}});
function init(){
/* Keep the branded loader visible long enough to be seen after a fresh login/reload. */
var loaderStartedAt=Date.now();
loadHomeParsha();
fetch("/api/site-content",{cache:"no-store"}).then(function(r){return r.ok?r.json():Promise.reject(new Error("site content unavailable"))}).then(function(x){return x&&x.site?x.site:fetch("site.json",{cache:"no-store"}).then(function(r){return r.ok?r.json():EMB})}).catch(function(){return fetch("site.json",{cache:"no-store"}).then(function(r){return r.ok?r.json():EMB}).catch(function(){return EMB})}).then(function(d){if(d){if(Array.isArray(d.products)){PRODUCTS=d.products}if(d.pages){PAGES=d.pages;if(PAGES.bulletin&&PAGES.bulletin.t==="עלון שבועי")PAGES.bulletin.t="עלון שבועי – פרשת חיי שרה"}if(d.bw===BW&&Array.isArray(d.bull))BULL=d.bull;else if(PAGES.bulletin)PAGES.bulletin.t=BT;if(d.winners&&Array.isArray(d.winners.nums))WIN={wk:d.winners.wk||"",nums:d.winners.nums,history:Array.isArray(d.winners.history)?d.winners.history:[]};if(d.home){if(d.home.v!==2){d.home.v=2;d.home.hero=HOME.hero}HOME=d.home}}}).catch(function(){}).then(function(){PAGES.links=PAGES.links||{t:"הרש-קישורים",l:"",b:""};PAGES.links.b=String(PAGES.links.b||"").replace(/תשלום התחייבויות ותרומות/g,"תשלום תרומות והתחייבויות").split("\n").filter(function(line){return line.indexOf("טופס עדכון פרטי חברי קהילה")<0&&line.indexOf("docs.google.com/forms/d/e/1FAIpQLSfflPfuiECzAHP0w1CCSNG9rzC067hSsiKjdoUGLhT6F-AU_A/viewform")<0}).join("\n").replace(/\n{3,}/g,"\n\n").trim();if(location.hostname==="preview.hershkop-shul.pages.dev"){var oldFamilyLink="ניהול ימי הולדת ואזכרות | https://preview.hershkop-shul.pages.dev/admin.html#family";PAGES.links.b=String(PAGES.links.b||"").split(oldFamilyLink).join("").trim();var familyLink="ימי הולדת בקהילה | https://preview.hershkop-shul.pages.dev/birthdays.html";PAGES.links.b=String(PAGES.links.b||"").split(familyLink).join("").trim();}return fetch("/api/lottery",{cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("Lottery API unavailable");return r.json()}).then(function(d){var w=d&&d.lottery;if(w&&Array.isArray(w.nums)&&w.nums.length===5)WIN={wk:w.wk||"",nums:w.nums,history:Array.isArray(w.history)?w.history:[]}}).catch(function(){})}).then(function(){return fetch("/api/bulletin",{cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("Bulletin API unavailable");return r.json()}).then(function(d){var b=d&&d.bulletin;if(b&&(b.pdfUrl||(Array.isArray(b.pages)&&b.pages.length))){BULL=b.pdfUrl?[{id:b.pdfUrl,pdf:true}]:b.pages.map(function(url){return{id:url}});if(PAGES.bulletin)PAGES.bulletin.t="עלון שבועי – פרשת "+String(b.parsha||"").trim()}}).catch(function(){})}).then(function(){return fetch("/api/discount",{cache:"no-store"}).then(function(r){return r.ok?r.json():{discount:0}}).then(function(d){GLOBAL_DISCOUNT=Math.max(0,Math.min(99,Number(d.discount)||0));GLOBAL_DISCOUNT_MIN_PRICE=Math.max(0,Number(d.minProductPrice)||0)}).catch(function(){GLOBAL_DISCOUNT=0}).then(function(){return fetch("/api/products").then(function(r){if(!r.ok)throw new Error("Products API request failed");return r.json()}).then(function(p){if(Array.isArray(p))PRODUCTS=p}).catch(function(err){console.warn("Products API unavailable:",err)})})}).then(function(){snap();route();var loaderWait=Math.max(0,1100-(Date.now()-loaderStartedAt));setTimeout(function(){document.documentElement.classList.remove("app-loading")},loaderWait)});
if(window.claude&&claude.use){claude.use("user").then(function(u){if(!(u&&u.canEdit&&u.canEdit()))return;return Promise.all([claude.use("artifact"),claude.use("assets")]).then(function(a){cloud=a[0];asset=a[1];if(cloud){document.getElementById("adm").hidden=false;route()}})}).catch(function(){})}}
init();

(function(){
  var installButton=document.getElementById("install-app");
  var deferredInstall=null;
  var isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent);
  var isStandalone=window.matchMedia("(display-mode: standalone)").matches||window.navigator.standalone===true;
  var installStorageKey="hershkop-shul-app-installed";
  function markInstalled(){
    try{localStorage.setItem(installStorageKey,"1")}catch(e){}
    installButton.hidden=true;
  }
  var previouslyInstalled=false;
  try{previouslyInstalled=localStorage.getItem(installStorageKey)==="1"}catch(e){}
  if(isStandalone||previouslyInstalled) installButton.hidden=true;
  window.addEventListener("beforeinstallprompt",function(event){
    event.preventDefault();
    deferredInstall=event;
    installButton.hidden=false;
  });

  installButton.addEventListener("click",function(){
    if(!("Notification" in window)||Notification.permission!=="granted"){
      if(typeof window.HSShowNotificationPrompt==="function")window.HSShowNotificationPrompt(true);
      else alert("יש לאשר את ההתראות לפני התקנת האפליקציה.");
      return;
    }
    if(deferredInstall){
      var promptEvent=deferredInstall;
      deferredInstall=null;
      promptEvent.prompt();
      promptEvent.userChoice.then(function(choice){
        if(choice&&choice.outcome==="accepted")markInstalled();
      }).catch(function(){});
    }else if(isIOS){
      alert('להתקנה באייפון: פתחו את תפריט השיתוף בדפדפן ובחרו "הוספה למסך הבית".');
    }else{
      alert('כעת פתחו את תפריט הדפדפן ובחרו "התקנת אפליקציה" או "הוספה למסך הבית".');
    }
  });
  window.addEventListener("appinstalled",markInstalled);
  if("serviceWorker" in navigator){
    window.addEventListener("load",function(){
      navigator.serviceWorker.register("./sw.js").catch(function(error){console.error("Service worker registration failed",error)});
    });
  }
})();
