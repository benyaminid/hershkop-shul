(function(){
"use strict";
const {detectParsha,canvasBlob,parseLotteryInput,parshaFromTitle}=window.HershkopAdminUtils;
const $=id=>document.getElementById(id);
let products=[], editing=null, editorOpen=false, pending=new Map(), pendingNew=[];
let activeAdminTab="products";
function setAdminTab(tab){
 activeAdminTab=tab;
 $("productsTab").hidden=tab!=="products";
 $("editor").hidden=tab!=="products"||!editorOpen;
 $("bannerTab").hidden=tab!=="banners";
 $("bulletinTab").hidden=tab!=="bulletin";
 $("lotteryTab").hidden=tab!=="lottery";
 $("rulesTab").hidden=tab!=="rules";
 $("managersTab").hidden=tab!=="managers";
 $("giftHistoryTab").hidden=tab!=="giftHistory";
 $("screenTab").hidden=tab!=="screen";

 document.querySelectorAll("[data-admin-tab]").forEach(b=>b.classList.toggle("active",b.dataset.adminTab===tab));
 $("add").hidden=tab!=="products";
 $("saveAll").hidden=tab!=="products"||!(pending.size||pendingNew.length);
 $("saveAllBottom").hidden=tab!=="products"||!(pending.size||pendingNew.length);
}
document.querySelectorAll("[data-admin-tab]").forEach(b=>b.addEventListener("click",()=>{const tab=b.dataset.adminTab;setAdminTab(tab);if(tab==="banners")pushStats.load();if(tab==="bulletin")bulletinLottery.loadBulletin();if(tab==="lottery")bulletinLottery.loadLottery();if(tab==="rules")rulesManager.loadRules();if(tab==="managers")orderManager.loadManagers();if(tab==="giftHistory")loadGiftHistory();if(tab==="screen")screenManager.load();if(tab==="removedMembers")removedMembersManager.load()}));
function splitRuleSections(site){
 const news=site&&site.pages&&site.pages.news||{},parts=String(news.b||"").split(/\n\s*\n/).filter(Boolean);
 const read=(part)=>{const lines=String(part||"").split("\n"),heading=(lines.shift()||"").trim().replace(/^\*|\*$/g,"").replace(/:$/,"").trim();return{heading,body:lines.join("\n").trim()}};
 const one=read(parts[0]||""),two=read(parts[1]||""),titles=Array.isArray(news.ruleTitles)?news.ruleTitles:[];
 const bodies=Array.isArray(news.ruleBodies)?news.ruleBodies:[];return {pageTitle:news.t||"",title1:titles[0]||one.heading||"נהלי חלוקת הרשקלים",body1:bodies[0]??one.body,title2:titles[1]||two.heading||"נהלי מכירת המתנות",body2:bodies[1]??two.body,title3:titles[2]||"נהלי אבות ובנים",body3:site.pages&&site.pages.fathers&&site.pages.fathers.b||""};
}
const catalogue=window.HershkopAdminCatalogue.create({$,escapeHtml,splitRuleSections,message});
const discountManager=window.HershkopAdminDiscount.create({$,api,message});
const orderManager=window.HershkopAdminOrders.create({$,api,message,escapeHtml});
const bulletinLottery=window.HershkopAdminBulletinLottery.create({$,api,message,showLogin,escapeHtml,detectParsha,canvasBlob,parseLotteryInput,parshaFromTitle});
const rulesManager=window.HershkopAdminRules.create({$,api,message,splitRuleSections});
const announcementManager=window.HershkopAdminAnnouncements.create({$,api,message,escapeHtml});
const pushStats=window.HershkopAdminPushStats.create({$,api,message});
const screenManager=window.HershkopAdminScreen.create({$,api,message});
async function loadGiftHistory(){
 const root=$("giftHistoryContent");root.innerHTML="";
 try{
  const data=await api("/api/admin/gift-history");
  const render=items=>items.length?items.map(item=>'<div class="item" style="cursor:default"><div class="itemmain"><strong>'+escapeHtml(item.name||"")+'</strong><small>'+escapeHtml(item.detail||"")+' · '+escapeHtml(item.dateLabel||"")+'</small></div></div>').join(""):'<p class="muted">אין עדיין רישומים בקטגוריה זו.</p>';
  const fathers=data.fathers||[],birthdays=data.birthdays||[];
  const groups=new Map();
  fathers.forEach(item=>{const parsha=item.parsha||"ללא פרשה",year=item.year||"";const key=parsha+"|"+year;if(!groups.has(key))groups.set(key,{parsha,year,items:[]});groups.get(key).items.push(item)});
  $("giftHistoryFathers").innerHTML=groups.size?Array.from(groups.values()).map(group=>'<details style="margin:8px 0"><summary style="cursor:pointer;font-weight:700">'+(group.parsha.startsWith("פרשת ")?escapeHtml(group.parsha):"פרשת "+escapeHtml(group.parsha))+(group.year?' '+escapeHtml(group.year):'')+' ('+group.items.length+')</summary><div style="padding-top:8px">'+render(group.items)+'</div></details>').join(""):'<p class="muted">אין עדיין רישומים בקטגוריה זו.</p>';
  $("giftHistoryBirthdays").innerHTML=render(birthdays);
  $("giftHistoryBirthdaysSummary").textContent="היסטוריית זכיות ביום הולדת ("+birthdays.length+")";
 }catch(error){root.innerHTML='<p class="notice error">טעינת היסטוריית הזכיות נכשלה: '+escapeHtml(error.message)+'</p>'}
}

async function api(url,options={}){
  const response=await fetch(url,{credentials:"same-origin",cache:"no-store",...options,headers:{"Content-Type":"application/json",...(options.headers||{})}});
  let data={};try{data=await response.json()}catch{}
  if(!response.ok){
    if(response.status===401)showLogin();
    const reason=data.reason||data.details||data.cause;
    const path=String(url).split("?")[0];
    const diagnostic=data.code?" | קוד אבחון: "+data.code:"";
    const error=new Error((data.error||data.message||"הפעולה נכשלה")+diagnostic+(reason?" | סיבה: "+reason:"")+" (HTTP "+response.status+", "+path+")");
    error.status=response.status;error.reason=reason||null;error.url=path;throw error;
  }
  return data;
}
function message(el,text,error=false){el.textContent=text;el.hidden=!text;el.classList.toggle("error",error);if(el.id==="listMsg"){const bottom=$("listMsgBottom");if(bottom){bottom.textContent=text;bottom.hidden=!text;bottom.classList.toggle("error",error)}}}
function showLogin(text=""){ $("login").hidden=false;$("app").hidden=true;$("logout").hidden=true;if(text)message($("loginMsg"),text,true); }
function showApp(){ $("login").hidden=true;$("app").hidden=false;$("logout").hidden=false;setAdminTab(activeAdminTab); }
function escapeHtml(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function updateSaveButtons(){
  const hasChanges=pending.size>0||pendingNew.length>0;
  $("saveAll").hidden=!hasChanges;
  $("saveAllBottom").hidden=!hasChanges;
}
function render(){
  const root=$("products");
  if(!products.length){root.innerHTML='<div class="empty">אין מוצרים במאגר.</div>';updateSaveButtons();return}
  root.innerHTML=products.map(p=>{
    const firstImage=(p.images&&p.images[0])||p.image;
    const image=firstImage&&(/^(https:\/\/|\/img\/|\/api\/images\/)/i.test(firstImage))
      ?'<img class="thumb" src="'+escapeHtml(firstImage)+'" alt="">'
      :'<div class="thumb" style="display:grid;place-items:center;font-size:1.8rem">'+escapeHtml(p.emoji||"🎁")+'</div>';
    const staged=pending.has(p.recordId)||pendingNew.some(x=>x.tempId===p.recordId);
    return '<div class="product-entry" data-product-entry="'+escapeHtml(p.recordId)+'"><div class="item">'+image+'<div class="itemmain"><strong>'+escapeHtml(p.name)+'</strong><small> · '+escapeHtml(p.price)+' הרשקלים · מלאי: '+(p.stock===null?"לא מוגדר":escapeHtml(p.stock))+(p.hidden?" · מוסתר":"")+(staged?" · ממתין לשמירה":"")+'</small></div><button type="button" class="secondary" data-edit="'+escapeHtml(p.recordId)+'">עריכה</button></div></div>';
  }).join("");
  if(editorOpen){
    if(editing){
      const entry=Array.from(root.querySelectorAll("[data-product-entry]")).find(el=>el.dataset.productEntry===String(editing));
      if(entry)entry.replaceChildren($("editor"));
      else $("editorHome").appendChild($("editor"));
    }else $("editorHome").appendChild($("editor"));
    $("editor").hidden=false;
  }
  updateSaveButtons();
}
async function load(){message($("listMsg"),"טוען מוצרים...");try{await discountManager.loadDiscount();const data=await api("/api/admin/products");products=(data.products||[]).sort((a,b)=>(Number(a.price)||0)-(Number(b.price)||0)||String(a.name||"").localeCompare(String(b.name||""),"he"));render();message($("listMsg"),"נטענו "+products.length+" מוצרים.");await announcementManager.loadBanners();await bulletinLottery.loadBulletin();await bulletinLottery.loadLottery();await orderManager.loadRequests();await orderManager.loadStockRequests()}catch(e){message($("listMsg"),e.message,true);if(e.status===401)throw e}}
const authManager=window.HershkopAdminAuth.create({$,api,message,showLogin,showApp,load,onLogout:()=>{pending.clear();pendingNew=[];}});
function resetForm(){
  editing=null;editorOpen=false;$("productForm").reset();
  $("editorTitle").textContent="מוצר חדש";$("save").textContent="הוסף לרשימת השמירה";
  $("deleteProduct").hidden=true;
  message($("formMsg"),"");$("editor").hidden=true;
  $("editorHome").appendChild($("editor"));
  render();
}
function edit(p){
  setAdminTab("products");
  // Keep a single editor open: detach it from the previous product before opening another.
  $("editor").hidden=true;
  $("editorHome").appendChild($("editor"));
  editing=p?p.recordId:null;editorOpen=true;
  $("editorTitle").textContent=p?"עריכת מוצר":"מוצר חדש";
  $("save").textContent="הוסף לרשימת השמירה";
  $("deleteProduct").hidden=!p;
  $("name").value=p?.name||"";$("price").value=p?.price??"";
  $("stock").value=p?.stock??"";
  $("images").value=(p?.images&&p.images.length?p.images:(p?.image?[p.image]:[])).join("\n");
  $("imageFile").value="";$("description").value=p?.description||"";
  $("tagSale").checked=(p?.tags||[]).includes("מבצע");$("tagNew").checked=(p?.tags||[]).includes("חדש");
  $("showZero").checked=!!p?.showZero;$("hidden").checked=!!p?.hidden;
  message($("formMsg"),"");render();$("editor").hidden=false;
  $("editor").scrollIntoView({behavior:"smooth",block:"start"});
}
function readPayload(){
  const tags=[];if($("tagSale").checked)tags.push("מבצע");if($("tagNew").checked)tags.push("חדש");
  return {
    name:$("name").value,price:$("price").value,
    stock:$("stock").value===""?null:$("stock").value,
    images:$("images").value.split("\n").map(x=>x.trim()).filter(Boolean),
    description:$("description").value,tags,
    showZero:$("showZero").checked,hidden:$("hidden").checked
  };
}
function applyPayload(product,payload){
  return {...product,name:payload.name,price:Number(payload.price)||0,
    stock:payload.stock===""||payload.stock===null?null:Number(payload.stock),
    emoji:product?.emoji||"🎁",images:payload.images,image:payload.images[0]||"",
    description:payload.description,tags:payload.tags,
    showZero:payload.showZero,hidden:payload.hidden};
}
async function saveAll(){
  const top=$("saveAll"),bottom=$("saveAllBottom");
  top.disabled=true;bottom.disabled=true;message($("listMsg"),"שומר את כל השינויים...");
  let saved=0;const failures=[];
  for(const [recordId,payload] of Array.from(pending.entries())){
    try{
      const data=await api("/api/admin/products",{method:"PATCH",body:JSON.stringify({...payload,recordId})});
      pending.delete(recordId);
      products=products.map(p=>p.recordId===recordId?data.product:p);
      saved++;
    }catch(err){failures.push((products.find(p=>p.recordId===recordId)?.name||"מוצר")+": "+err.message)}
  }
  for(const item of pendingNew.slice()){
    try{
      const data=await api("/api/admin/products",{method:"POST",body:JSON.stringify(item.payload)});
      pendingNew=pendingNew.filter(x=>x.tempId!==item.tempId);
      products=products.map(p=>p.recordId===item.tempId?data.product:p);
      saved++;
    }catch(err){failures.push(item.payload.name+": "+err.message)}
  }
  render();top.disabled=false;bottom.disabled=false;
  if(failures.length)message($("listMsg"),"נשמרו "+saved+" שינויים. "+failures.length+" לא נשמרו: "+failures.join(" | "),true);
  else message($("listMsg"),saved?"כל "+saved+" השינויים נשמרו בהצלחה.":"אין שינויים שממתינים לשמירה.");
}
$("add").addEventListener("click",()=>edit(null));
$("cancel").addEventListener("click",resetForm);
$("deleteProduct").addEventListener("click",async()=>{
  if(!editing)return;
  const id=editing,p=products.find(x=>x.recordId===id);if(!p)return;
  if(!confirm("למחוק לצמיתות את המוצר \""+p.name+"\"? אי אפשר לשחזר פעולה זו."))return;
  if(String(id).indexOf("draft-")===0){
    pendingNew=pendingNew.filter(x=>x.tempId!==id);
    products=products.filter(x=>x.recordId!==id);
    resetForm();render();message($("listMsg"),"המוצר הוסר מהרשימה.");return;
  }
  const button=$("deleteProduct");button.disabled=true;message($("formMsg"),"מוחק את המוצר...");
  try{
    await api("/api/admin/products",{method:"DELETE",body:JSON.stringify({recordId:id,permanent:true})});
    pending.delete(id);
    products=products.filter(x=>x.recordId!==id);
    resetForm();render();message($("listMsg"),"המוצר \""+p.name+"\" נמחק.");
  }catch(err){message($("formMsg"),"המחיקה נכשלה: "+err.message,true)}
  finally{button.disabled=false}
});
$("products").addEventListener("click",e=>{
  const button=e.target.closest("button[data-edit]");if(!button)return;
  e.preventDefault();e.stopPropagation();
  const p=products.find(x=>x.recordId===button.dataset.edit);if(p)edit(p);
});
$("imageFile").addEventListener("change",async()=>{
 const files=Array.from($("imageFile").files||[]);if(!files.length)return;
 if(files.some(file=>file.size>5*1024*1024)){message($("formMsg"),"כל תמונה חייבת להיות עד 5MB",true);$("imageFile").value="";return}
 const urls=$("images").value.split("\n").map(x=>x.trim()).filter(Boolean);
 try{for(let i=0;i<files.length;i++){message($("formMsg"),"מעלה תמונה "+(i+1)+" מתוך "+files.length+"...");const form=new FormData();form.append("file",files[i]);const response=await fetch("/api/admin/upload",{method:"POST",credentials:"same-origin",body:form});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||"העלאת התמונה נכשלה");urls.push(data.url)}$("images").value=Array.from(new Set(urls)).join("\n");message($("formMsg"),"התמונות הועלו. שמור את המוצר כדי לקשר אותן אליו.");}
 catch(err){$("images").value=urls.join("\n");message($("formMsg"),err.message,true)}
 $("imageFile").value="";
});
$("productForm").addEventListener("submit",e=>{
  e.preventDefault();
  const payload=readPayload();
  if(editing&&String(editing).indexOf("draft-")===0){
    const item=pendingNew.find(x=>x.tempId===editing);
    if(item)item.payload=payload;
    products=products.map(p=>p.recordId===editing?applyPayload(p,payload):p);
  }else if(editing){
    pending.set(editing,payload);
    products=products.map(p=>p.recordId===editing?applyPayload(p,payload):p);
  }else{
    const tempId="draft-"+Date.now()+"-"+Math.random().toString(36).slice(2,7);
    pendingNew.push({tempId,payload});
    products.push(applyPayload({recordId:tempId},payload));
  }
  resetForm();render();message($("listMsg"),"השינוי נוסף לרשימת השמירה. אפשר לערוך מוצרים נוספים לפני השמירה.");
});
$("saveAll").addEventListener("click",saveAll);
$("saveAllBottom").addEventListener("click",saveAll);


authManager.start();
})();
