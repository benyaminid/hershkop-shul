(function(){
"use strict";
function create({$,api,message,splitRuleSections}){
 let rulesSite=null;
function rulesMessage(text,error=false){message($("rulesMsg"),text,error)}
function fillRules(site){rulesSite=JSON.parse(JSON.stringify(site||{}));const v=splitRuleSections(rulesSite);
 $("rulesPageTitle").value=v.pageTitle;$("rulesTitle1").value=v.title1;$("rulesBody1").value=v.body1;$("rulesTitle2").value=v.title2;$("rulesBody2").value=v.body2;$("rulesTitle3").value=v.title3;$("rulesBody3").value=v.body3;
}
async function loadRules(){rulesMessage("טוען את הנהלים...");try{const data=await api("/api/site-content");let site=data.site;if(!site){const response=await fetch("/site.json",{cache:"no-store"});if(!response.ok)throw new Error("לא ניתן לטעון את נתוני האתר");site=await response.json()}fillRules(site);rulesMessage("הנהלים נטענו. אפשר לערוך ולשמור.")}catch(e){rulesMessage("טעינת הנהלים נכשלה: "+e.message,true)}}
async function saveRules(){
 if(["rulesPageTitle","rulesTitle1","rulesTitle2","rulesTitle3"].some(id=>!$(id).value.trim())){rulesMessage("יש למלא את כל הכותרות.",true);return}
 const next=JSON.parse(JSON.stringify(rulesSite||{}));next.pages=next.pages||{};next.pages.news=next.pages.news||{};next.pages.fathers=next.pages.fathers||{};
 const t1=$("rulesTitle1").value.trim(),t2=$("rulesTitle2").value.trim(),t3=$("rulesTitle3").value.trim();
 next.pages.news.t=$("rulesPageTitle").value.trim();next.pages.news.b="*"+t1+":*\n"+$("rulesBody1").value.trim()+"\n\n*"+t2+":*\n"+$("rulesBody2").value.trim();
 next.pages.news.ruleTitles=[t1,t2,t3];next.pages.news.ruleBodies=[$("rulesBody1").value,$("rulesBody2").value];next.pages.fathers.b=$("rulesBody3").value;
 const button=$("rulesSave");button.disabled=true;rulesMessage("שומר את הנהלים...");
 try{const result=await api("/api/site-content",{method:"PUT",body:JSON.stringify({site:next})});fillRules(result.site||next);rulesMessage("הנהלים נשמרו בהצלחה ומוצגים באתר.")}catch(e){rulesMessage("שמירת הנהלים נכשלה: "+e.message,true)}finally{button.disabled=false}
}
$("rulesSave").addEventListener("click",saveRules);$("rulesReload").addEventListener("click",loadRules);
 return {loadRules};
}
window.HershkopAdminRules={create};
})();
