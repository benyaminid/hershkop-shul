(function(){
"use strict";
function create({$,escapeHtml,splitRuleSections,message}){
 let catalogueProducts=[];
 let catalogueExcluded=[];
function catalogueVisible(p){
  return !p.h&&(p.s==null||Number(p.s)>0||p.z===true);
}
function catalogueMessage(text,error=false){message($("catalogueMsg"),text,error)}
function catalogueImages(p){
  const urls=Array.isArray(p.imgs)&&p.imgs.length?p.imgs:(p.img?[p.img]:[]);
  return urls.slice(0,2);
}
function catalogueProductCard(p,index,printMode=false){
  const urls=catalogueImages(p);
  const src=u=>printMode?escapeHtml(new URL(u,location.origin).href):escapeHtml(u);
  let media;
  if(urls.length===2){
    media='<div class="catalogue-fan"><img src="'+src(urls[0])+'" alt="" onerror="this.style.display=\'none\'"><img src="'+src(urls[1])+'" alt="" onerror="this.style.display=\'none\'"></div>';
  }else if(urls.length===1){
    media='<img class="single-product-image" src="'+src(urls[0])+'" alt="" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'grid\'"><div class="emoji" style="display:none">'+escapeHtml(p.e||"🎁")+'</div>';
  }else{
    media='<div class="emoji">'+escapeHtml(p.e||"🎁")+'</div>';
  }
  return '<article class="product">'+media+'<div class="name">'+escapeHtml(p.n||"מוצר")+'</div><div class="price">'+escapeHtml(Number(p.p||0).toLocaleString("he-IL"))+' הרשקלים</div></article>';
}
function catalogueSettings(){
  const columns=Math.max(1,Math.min(6,Math.floor(Number($("catalogueColumns").value)||3)));
  const rows=Math.max(1,Math.min(8,Math.floor(Number($("catalogueRows").value)||4)));
  $("catalogueColumns").value=columns;$("catalogueRows").value=rows;
  return {columns,rows,perPage:columns*rows};
}
function renderCatalogue(){
  const root=$("cataloguePreview");
  const selected=catalogueProducts.filter(p=>!catalogueExcluded.includes(p));
  const removed=catalogueProducts.filter(p=>catalogueExcluded.includes(p));
  if(!catalogueProducts.length){root.className="empty";root.textContent="אין כרגע מוצרים פעילים להצגה בקטלוג.";return}
  root.className="";
  root.innerHTML='<strong>בקטלוג: '+selected.length+' מוצרים. הוסרו מהקטלוג: '+removed.length+'.</strong>'+
    '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px;margin-top:12px">'+
    selected.map((p)=>'<div style="display:flex;align-items:center;gap:8px;min-width:0;padding:8px;border:1px solid var(--line);border-radius:10px">'+
      '<div style="min-width:0;flex:1"><strong style="display:block;overflow-wrap:anywhere">'+escapeHtml(p.n)+'</strong><small>'+escapeHtml(p.p)+' הרשקלים</small></div>'+
      '<button type="button" class="secondary" data-catalogue-remove="'+catalogueProducts.indexOf(p)+'">הסר</button></div>').join("")+'</div>'+
    (removed.length?'<h3 style="margin-top:16px">מוצרים שהוסרו</h3><div style="display:flex;flex-wrap:wrap;gap:7px">'+removed.map(p=>'<button type="button" class="secondary" data-catalogue-restore="'+catalogueProducts.indexOf(p)+'">החזר: '+escapeHtml(p.n)+'</button>').join("")+'</div>':'');
  $("cataloguePrint").disabled=!selected.length;
}
async function loadCatalogue(){
  catalogueMessage("טוען את המוצרים כפי שהם מוצגים בחנות...");
  $("catalogueRefresh").disabled=true;$("cataloguePrint").disabled=true;
  try{
    const response=await fetch("/api/products",{credentials:"same-origin",cache:"no-store"});
    if(!response.ok)throw new Error("טעינת נתוני החנות נכשלה ("+response.status+").");
    const data=await response.json();
    if(!Array.isArray(data))throw new Error("התקבל מבנה נתונים לא תקין מהחנות.");
    catalogueProducts=data.filter(catalogueVisible).sort((x,y)=>(Number(x.p)||0)-(Number(y.p)||0)||String(x.n||"").localeCompare(String(y.n||""),"he"));
    catalogueExcluded=[];
    renderCatalogue();
    catalogueMessage("הקטלוג עודכן. "+catalogueProducts.length+" מוצרים פעילים נטענו. אפשר להסיר ולהחזיר מוצרים לפני ההדפסה.");
    $("cataloguePrint").disabled=!catalogueProducts.length;
  }catch(error){catalogueMessage(error.message||"לא ניתן לטעון את המוצרים.",true)}
  finally{$("catalogueRefresh").disabled=false}
}
$("cataloguePreview").addEventListener("click",e=>{
  const remove=e.target.closest("[data-catalogue-remove]");
  const restore=e.target.closest("[data-catalogue-restore]");
  if(remove){const p=catalogueProducts[Number(remove.dataset.catalogueRemove)];if(p&&!catalogueExcluded.includes(p))catalogueExcluded.push(p);renderCatalogue()}
  if(restore){const p=catalogueProducts[Number(restore.dataset.catalogueRestore)];catalogueExcluded=catalogueExcluded.filter(x=>x!==p);renderCatalogue()}
});
async function printCatalogue(){
  const selected=catalogueProducts.filter(p=>!catalogueExcluded.includes(p));
  if(!selected.length){catalogueMessage("אין מוצרים לייצוא. החזר לפחות מוצר אחד לקטלוג.",true);return}
  const {columns,rows,perPage}=catalogueSettings();
  const contentPageCount=Math.ceil(selected.length/perPage);
  const pageCount=contentPageCount+2;
  const pages=[];
  const w=window.open("","_blank");
  if(!w){catalogueMessage("הדפדפן חסם חלון חדש. אפשר לאפשר חלונות קופצים לאתר ולנסות שוב.",true);return}
  w.document.write('<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><title>טוען קטלוג...</title><body style="font-family:Arial;padding:30px;text-align:center">טוען את הנהלים ומכין את הקטלוג להדפסה...</body></html>');
  let rulesSite=null;
  try{const response=await fetch("/api/site-content",{credentials:"same-origin",cache:"no-store"});if(response.ok){const data=await response.json();rulesSite=data&&data.site||null}}catch(error){}
  if(!rulesSite){try{const response=await fetch("site.json",{cache:"no-store"});if(response.ok)rulesSite=await response.json()}catch(error){}}
  if(!rulesSite||!rulesSite.pages){w.close();catalogueMessage("לא ניתן לטעון את הנהלים. הקטלוג לא נוצר כדי שלא יחסר תוכן.",true);return}
  pages.push('<section class="page cover" dir="rtl"><div class="cover-brand" style="--cover-bg:url(\'img/'+String(rulesSite.home&&rulesSite.home.hero||"")+'.jpg\')"><img src="img/'+String(rulesSite.home&&rulesSite.home.hero||"")+'.jpg" alt="סמל הרשקופ שול"></div><div class="cover-title">קטלוג הפרסים</div><div class="cover-notes"><img class="cover-note note-one" src="img/3f8a82a5a40e4e81669c4459d17b0a45.jpg" alt="שטר הרשקופ"><img class="cover-note note-two" src="img/315b3bfa98758add21befb6ac9e7f736.jpg" alt="שטר הרשקופ"><img class="cover-note note-three" src="img/353c8c991d36649373f2fdfb155c46ec.jpg" alt="שטר הרשקופ"><img class="cover-note note-four" src="img/1341a13aaf4ce8a81c46bea8acd793cd.jpg" alt="שטר הרשקופ"></div><div class="cover-footer">הרשקופ שול · בית כנסת · קהילה · משפחה</div></section>');
  for(let i=0;i<contentPageCount;i++){
    const items=selected.slice(i*perPage,(i+1)*perPage);
    const cards=items.map((p,j)=>catalogueProductCard(p,j,true)).join("");
    const cellHeight=(255-(rows-1)*2.5)/rows;
    const imageHeight=Math.max(1,Math.min(48,cellHeight-17.4,420/perPage,125/columns*.72));
    pages.push('<section class="page" dir="rtl" style="--rows:'+rows+';--columns:'+columns+';--cell-height:'+cellHeight.toFixed(1)+'mm;--cell-width:'+(192/columns).toFixed(2)+'mm;--image-height:'+imageHeight.toFixed(1)+'mm"><header class="page-head"><div class="brand">הרש-שופ</div><div class="heading">קטלוג הפרסים</div></header><div class="products" style="grid-template-columns:repeat('+columns+',minmax(0,1fr));grid-template-rows:repeat('+rows+',minmax(0,1fr))">'+cards+'</div><footer>הרשקופ שול · '+(i+2)+'</footer></section>');
  }
  const ruleValues=splitRuleSections(rulesSite);
  const ruleSections=[
    {title:ruleValues.title1,body:ruleValues.body1},
    {title:ruleValues.title2,body:ruleValues.body2},
    {title:ruleValues.title3,body:ruleValues.body3}
  ];
  const renderRuleSection=(title,body,extraBody)=>{
    const paragraphs=String(body||"").split("\n").filter(line=>line.trim()).map(line=>{const value=line.trim(),isList=/^(?:\d+[.)]|[א-ת][.)])\s*/u.test(value);return '<p'+(isList?' class="rule-list-line"':'')+'>'+escapeHtml(value).replace(/\*([^*\n]+)\*/g,"<strong>$1</strong>")+'</p>'}).join("");
    const extraParagraphs=String(extraBody||"").split("\n").filter(line=>line.trim()).map(line=>{const value=line.trim(),isList=/^(?:\d+[.)]|[א-ת][.)])\s*/u.test(value);return '<p'+(isList?' class="rule-list-line"':'')+'>'+escapeHtml(value).replace(/\*([^*\n]+)\*/g,"<strong>$1</strong>")+'</p>'}).join("");
    const extraMarkup=extraBody!==undefined?'<p class="rule-extra-heading"><strong>תנאים נוספים</strong></p>'+extraParagraphs:"";
    return '<section class="catalogue-rule-section"><h2>'+escapeHtml(title)+'</h2><div class="catalogue-rule-copy">'+paragraphs+extraMarkup+'</div></section>';
  };
  const extraConditionsMatch=String(ruleSections[2].body||"").match(/(?:^|\n)\s*\*?תנאים נוספים:?\*?\s*\n/i);
  let fathersBody=ruleSections[2].body||"",extraConditionsBody=null;
  if(extraConditionsMatch){
    const splitAt=extraConditionsMatch.index+(extraConditionsMatch[0].startsWith("\n")?1:0);
    fathersBody=fathersBody.slice(0,splitAt).trim();
    extraConditionsBody=String(ruleSections[2].body||"").slice(extraConditionsMatch.index+extraConditionsMatch[0].length).trim();
  }
  const firstPageMarkup=renderRuleSection(ruleSections[0].title,ruleSections[0].body)+renderRuleSection(ruleSections[1].title,ruleSections[1].body)+renderRuleSection(ruleSections[2].title,fathersBody,extraConditionsBody===null?undefined:extraConditionsBody);
  pages.push('<section class="page rules-page" dir="rtl"><header class="page-head"><div class="brand">הרשקופ שול</div><div class="heading">נהלי חלוקה, מכירה ואבות ובנים</div></header><div class="catalogue-rules">'+firstPageMarkup+'</div><footer>הרשקופ שול · '+(contentPageCount+2)+'</footer></section>');
    const documentPages=pages.join("");
  w.document.open();
  w.document.write('<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="'+location.origin+'/"><title>קטלוג הרש-שופ להדפסה</title><link href="https://fonts.googleapis.com/css2?family=Heebo:wght@400;500;600;700;800&display=swap" rel="stylesheet"><style>*{box-sizing:border-box}html,body{margin:0;padding:0;font-family:Heebo,Arial,sans-serif;color:#eef0f5}.page{-webkit-print-color-adjust:exact;print-color-adjust:exact;width:210mm;height:297mm;padding:10mm 12mm 8mm;display:flex;flex-direction:column;direction:rtl;position:relative;isolation:isolate;overflow:hidden;background:radial-gradient(ellipse at 8% 12%,rgba(49,78,133,.42),transparent 38%),radial-gradient(ellipse at 94% 88%,rgba(177,127,39,.18),transparent 34%),linear-gradient(145deg,#0b1020 0%,#111a2d 54%,#0b1222 100%)}.page:before,.page:after{content:"";position:absolute;z-index:-1;pointer-events:none;border-radius:50%}.page:before{width:78mm;height:78mm;top:-43mm;left:-25mm;border:1px solid rgba(224,178,88,.26);box-shadow:0 0 0 5mm rgba(224,178,88,.035),0 0 0 11mm rgba(143,176,236,.035)}.page:after{width:52mm;height:52mm;bottom:-30mm;right:-19mm;border:1px solid rgba(143,176,236,.2);box-shadow:0 0 0 6mm rgba(143,176,236,.035),0 0 0 12mm rgba(224,178,88,.025)}.page-head{height:22mm;flex:none;border-bottom:1px solid rgba(224,178,88,.32);display:flex;align-items:center;justify-content:space-between;margin-bottom:4mm;position:relative}.page-head:after{content:"✦  ·  ✧  ·  ✦";position:absolute;bottom:-2.5mm;left:4mm;color:rgba(224,178,88,.65);font-size:8pt;letter-spacing:2px}.brand{font-size:17pt;font-weight:800;color:#e0b258;text-shadow:0 2px 14px rgba(224,178,88,.18)}.heading{font-size:11pt;font-weight:700;color:#a9c3f0}.products{flex:1;min-height:0;display:grid;gap:1.5mm}.product{min-width:0;min-height:0;border:0;border-radius:0;background:linear-gradient(145deg,rgba(255,255,255,.045),rgba(255,255,255,.012));padding:1mm;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;overflow:hidden;break-inside:avoid;position:relative}.product:before{content:"✧";position:absolute;top:1mm;inset-inline-end:2mm;color:rgba(224,178,88,.48);font-size:9pt}.product img,.emoji{width:100%;height:var(--image-height);max-height:var(--image-height);min-height:0;object-fit:contain;flex:none;border:0;outline:0;box-shadow:none;background:transparent;mix-blend-mode:normal}.product .catalogue-fan{height:var(--image-height);max-height:var(--image-height);width:100%;max-width:100%;display:block;position:relative;flex:none;overflow:hidden;isolation:isolate}.catalogue-fan img{position:absolute;top:0;width:54%;max-width:54%;height:100%;object-fit:contain;display:block}.catalogue-fan img:first-child{left:7%;transform:rotate(-7deg);z-index:3}.catalogue-fan img:last-child{right:7%;transform:rotate(7deg);z-index:2}.single-product-image{display:block}.emoji{display:grid;place-items:center;font-size:27pt}.name{font-size:clamp(11pt,min(calc(var(--cell-height)*.075),calc(var(--cell-width)*.12)),16pt);font-weight:700;color:#f1f3f8;line-height:1.2;margin-top:1mm;max-height:2.4em;min-height:2.2em;flex:none;overflow:hidden;display:flex;align-items:center;justify-content:center}.price{font-size:clamp(13pt,min(calc(var(--cell-height)*.085),calc(var(--cell-width)*.14)),18pt);font-weight:800;color:#e0b258;line-height:1.15;margin-top:1mm;flex:none;white-space:nowrap;text-shadow:0 1px 10px rgba(224,178,88,.14)}.page footer{height:5mm;flex:none;text-align:center;color:#8390a8;font-size:7pt;padding-top:1mm}.page.blank{background:#0b1020}.catalogue-rules{flex:1;min-height:0;display:flex;flex-direction:column;gap:2mm}.catalogue-rule-section{flex:1 1 0;min-height:0;display:flex;flex-direction:column;padding:2.2mm 3mm;background:linear-gradient(135deg,rgba(255,255,255,.055),rgba(255,255,255,.015));border:0.25mm solid rgba(224,178,88,.28);overflow:hidden}.catalogue-rule-section h2{flex:none;margin:0 0 1.5mm;padding:0 0 1mm;border-bottom:.25mm solid rgba(224,178,88,.35);font-size:11.5pt;line-height:1.2;color:#e0b258}.catalogue-rule-copy{flex:1 1 0;min-height:0;min-width:0;display:block;column-count:2;column-gap:4mm;column-fill:auto;overflow:hidden;padding-top:.4mm;font-size:9pt;line-height:1.3}.catalogue-rule-copy p{margin:0 0 1mm;font-size:inherit;line-height:inherit;color:#edf1f8;overflow-wrap:anywhere;text-align:right;break-inside:avoid}.catalogue-rule-copy p.rule-list-line{padding-right:2mm;text-indent:-1.2mm}.catalogue-rule-copy .rule-extra-heading{break-before:column;-webkit-column-break-before:always;break-inside:avoid;margin:0;padding:0;font:inherit;line-height:inherit;color:inherit}.catalogue-rule-copy strong{color:#f3d28e;font-weight:800}.rules-banner{height:32mm;flex:none;display:flex;align-items:center;justify-content:center;margin:0 0 2mm;overflow:hidden}.rules-banner img{display:block;width:100%;height:100%;object-fit:contain}.rules-page .page-head{height:13mm;margin-bottom:3mm}.page.cover{padding:12mm 9mm 9mm;align-items:center;justify-content:space-between;text-align:center;background:radial-gradient(ellipse at 50% 35%,rgba(49,78,133,.55),transparent 48%),radial-gradient(ellipse at 50% 100%,rgba(177,127,39,.2),transparent 40%),linear-gradient(145deg,#080d19 0%,#121d32 52%,#090f1d 100%)}.cover-brand{position:relative;display:flex;align-items:center;justify-content:center;width:calc(100% + 18mm);height:auto;flex:none;margin:0 -9mm 1mm;overflow:hidden}.cover-brand img{position:relative;z-index:1;display:block;width:calc(100% - 18mm);height:auto;max-width:none;object-fit:contain;mix-blend-mode:normal;filter:none}.cover-title{font-size:25pt;font-weight:800;color:#f4e5bf;text-shadow:0 3px 18px rgba(224,178,88,.22);margin-top:1mm}.cover-subtitle{font-size:11pt;font-weight:600;color:#a9c3f0;margin-top:-5mm}.cover-notes{position:relative;width:100%;height:112mm;flex:none;margin:0 auto}.cover-note{position:absolute;width:91%;height:36mm;object-fit:contain;filter:drop-shadow(0 3px 4px rgba(0,0,0,.45))}.cover-note.note-one{top:1mm;left:2%;transform:rotate(-7deg);z-index:1}.cover-note.note-two{top:25mm;right:1%;transform:rotate(5deg);z-index:2}.cover-note.note-three{top:49mm;left:2%;transform:rotate(-4deg);z-index:3}.cover-note.note-four{top:73mm;right:1%;transform:rotate(6deg);z-index:4}.cover-footer{font-size:8pt;font-weight:600;color:#c6d2e8;letter-spacing:.3px}@page{size:A4 portrait;margin:0}@media screen{body{background:#080d18}.page{margin:12px auto;box-shadow:0 5px 28px rgba(0,0,0,.4)}}.pdf-export #catalogue-export{width:210mm;margin:0;padding:0}.pdf-export .page{margin:0!important;box-shadow:none!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}@media print{html,body{margin:0!important;padding:0!important;background:#080d18!important}.page{margin:0!important;page-break-after:always;break-after:page;-webkit-print-color-adjust:exact;print-color-adjust:exact}.page:last-child{page-break-after:auto;break-after:auto}}</style></head><body class="pdf-export"><main id="catalogue-export">'+documentPages+'</main><script>window.addEventListener("load",async function(){var fadeCover=function(){return new Promise(function(resolve,reject){var img=document.querySelector(".cover-brand img");if(!img){resolve();return}var process=function(){try{var canvas=document.createElement("canvas"),ctx=canvas.getContext("2d",{willReadFrequently:true});canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;ctx.drawImage(img,0,0);var frame=ctx.getImageData(0,0,canvas.width,canvas.height),data=frame.data,w=canvas.width,h=canvas.height,smooth=function(v){v=Math.max(0,Math.min(1,v));return v*v*(3-2*v)};for(var y=0;y<h;y++){var vy=smooth(y/(h*.30))*smooth((h-1-y)/(h*.30));for(var x=0;x<w;x++){var vx=smooth(x/(w*.16))*smooth((w-1-x)/(w*.16));var k=(y*w+x)*4;data[k+3]=Math.round(data[k+3]*vx*vy)}}ctx.putImageData(frame,0,0);img.onload=function(){resolve()};img.onerror=reject;img.src=canvas.toDataURL("image/png")}catch(e){reject(e)}};if(img.complete&&img.naturalWidth)process();else{img.onload=process;img.onerror=reject}})};try{await fadeCover()}catch(e){console.error("Cover alpha fade failed",e)}var printNow=function(){document.querySelectorAll(".catalogue-rule-section").forEach(function(section){var copy=section.querySelector(".catalogue-rule-copy");if(!copy)return;var fits=function(){return copy.scrollWidth<=copy.clientWidth+2&&copy.scrollHeight<=copy.clientHeight+2};copy.style.columnCount="2";for(var size=9;size>=7.2&&!fits();size-=.2)copy.style.fontSize=size.toFixed(1)+"pt";if(!fits()){copy.style.columnCount="3";for(var smaller=7.2;smaller>=6.2&&!fits();smaller-=.2)copy.style.fontSize=smaller.toFixed(1)+"pt"}});setTimeout(function(){window.print()},250)};if(document.fonts&&document.fonts.ready)await document.fonts.ready;printNow()})<\/script></body></html>');
  w.document.close();
  catalogueMessage("הקטלוג מוכן. בחלון ההדפסה בחר יעד \"שמירה כ-PDF\", גודל A4 לאורך, והפעל \"גרפיקת רקע\" כדי לשמור על הצבעים והדהייה.");
}
$("catalogueColumns").addEventListener("change",()=>{catalogueSettings();catalogueMessage("הפריסה עודכנה. ההגדרות יחולו בייצוא הבא.")});
$("catalogueRows").addEventListener("change",()=>{catalogueSettings();catalogueMessage("הפריסה עודכנה. ההגדרות יחולו בייצוא הבא.")});
$("catalogueDetails").addEventListener("toggle",()=>{if($("catalogueDetails").open)loadCatalogue()});
$("catalogueRefresh").addEventListener("click",loadCatalogue);
$("cataloguePrint").addEventListener("click",()=>printCatalogue(false));
$("catalogueDownload").addEventListener("click",()=>printCatalogue(true));
 return {loadCatalogue,printCatalogue};
}
window.HershkopAdminCatalogue={create};
})();
