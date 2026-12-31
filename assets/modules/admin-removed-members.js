(function(){
"use strict";
function create({$,api,escapeHtml}){
 const root=$("removedMembersList"),status=$("removedMembersMsg"),refresh=$("removedMembersRefresh");
 const roleLabel=role=>role==="HEAD"?"ראש בית אב":role==="SPOUSE"?"בן/בת זוג":"ילד/ה";
 function render(people){
  if(!people.length){root.innerHTML='<p class="muted">אין כרגע אנשי קשר לא פעילים במאגר.</p>';return}
  root.innerHTML=people.map(p=>{
   const name=[p.firstName,p.lastName].filter(Boolean).join(" ")||"איש קשר ללא שם";
   const details=[p.familyName||"משפחה לא ידועה",roleLabel(p.role),p.phoneNumber?"טלפון: "+p.phoneNumber:"",p.nickname?"כינוי: "+p.nickname:"",Number(p.familyActive)===0?"משפחה לא פעילה":""].filter(Boolean).join(" · ");
   return '<section class="panel" style="margin:10px 0;padding:12px" data-id="'+escapeHtml(p.id)+'" data-family-id="'+escapeHtml(p.familyId)+'" data-version="'+Number(p.version)+'"><div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap"><div style="min-width:0"><strong>'+escapeHtml(name)+'</strong><div class="muted" style="font-size:13px;margin-top:4px">'+escapeHtml(details)+'</div><div class="muted" style="font-size:11px;margin-top:4px">מזהה: <bdi>'+escapeHtml(p.id)+'</bdi></div></div><button type="button" class="danger" data-permanent-delete>מחיקה מוחלטת מהמאגר</button></div><div class="status" role="status"></div></section>';
  }).join("");
  root.querySelectorAll("[data-permanent-delete]").forEach(button=>button.addEventListener("click",()=>remove(button)));
 }
 async function load(){
  refresh.disabled=true;
  status.textContent="טוען אנשי קשר לא פעילים...";
  status.hidden=false;status.classList.remove("error");
  try{
   const data=await api("/api/family/admin/removed-members");
   const people=data.people||[];
   render(people);
   status.textContent="נטענו "+people.length+" אנשי קשר לא פעילים.";
  }catch(error){
   status.textContent="טעינת אנשי הקשר נכשלה: "+error.message;
   status.classList.add("error");
  }finally{refresh.disabled=false}
 }
 async function remove(button){
  const card=button.closest("[data-id]"),id=card.dataset.id,familyId=card.dataset.familyId,version=Number(card.dataset.version);
  const name=card.querySelector("strong")?.textContent||"איש הקשר";
  if(!window.confirm("למחוק לצמיתות את "+name+"?\nהרשומה, תאריכי הלידה, הקשרים, ההרשאות, נתוני האירועים ופרטי הביקורת האישיים יימחקו מהמאגר. הפעולה בלתי הפיכה. השורה המקורית בגיליון Google וגיבויים חיצוניים אינם נמחקים בפעולה זו."))return;
  if(window.prompt("לאישור המחיקה הקלד בדיוק: מחיקה מוחלטת")!=="מחיקה מוחלטת")return;
  const cardStatus=card.querySelector(".status");
  button.disabled=true;cardStatus.textContent="מוחק את הרשומה לצמיתות...";
  try{
   const result=await api("/api/family/my-family/delete-member",{method:"POST",body:JSON.stringify({confirm:"DELETE_PERSON_PERMANENTLY",personId:id,personVersion:version,familyId})});
   if(!result.deleted||!result.verified)throw new Error("לא ניתן לאמת שהמחיקה הושלמה. רענן את הרשימה ובדוק את הרשומה.");
   cardStatus.textContent="הרשומה נמחקה לצמיתות מהמאגר";
   await load();
  }catch(error){cardStatus.textContent=error.message||"לא ניתן למחוק את איש הקשר לצמיתות";button.disabled=false}
 }
 refresh.addEventListener("click",load);
 return {load};
}
window.HershkopAdminRemovedMembers={create};
})();