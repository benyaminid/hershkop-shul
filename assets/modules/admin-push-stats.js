(function(){
"use strict";
function create({$,api,message}){
  const status=$("pushStatsMsg");
  async function load(){
    message(status,"טוען נתוני התראות...");
    try{
      const data=await api("/api/admin/push-stats");
      $("pushStatsRate").textContent=Number(data.enabledPeople).toLocaleString("he-IL")+" מתוך "+Number(data.totalPeople).toLocaleString("he-IL")+" ("+Number(data.percentage).toLocaleString("he-IL")+"%)";
      $("pushStatsPermissionGranted").textContent=Number(data.permissionGrantedPeople||0).toLocaleString("he-IL");
      $("pushStatsUnidentified").textContent=Number(data.unidentifiedPeople||0).toLocaleString("he-IL");
      const list=$("pushStatsNames");
      list.replaceChildren();
      (data.enabledNames||[]).forEach(person=>{
        const item=document.createElement("li");
        item.textContent=person.name;
        list.appendChild(item);
      });
      $("pushStatsNamesCount").textContent=Number(data.enabledPeople).toLocaleString("he-IL");
      $("pushStatsNamesEmpty").hidden=!!(data.enabledNames||[]).length;
      const missingList=$("pushStatsMissingLogins");
      missingList.replaceChildren();
      (data.notListedLogins||[]).forEach(login=>{
        const item=document.createElement("li");
        item.style.breakInside="avoid";
        const name=document.createElement("strong");
        name.textContent=login.name;
        const reason=document.createElement("div");
        reason.className="muted";
        reason.style.fontSize="12px";
        reason.style.lineHeight="1.45";
        reason.textContent=login.reason;
        item.append(name,reason);
        missingList.appendChild(item);
      });
      $("pushStatsMissingCount").textContent=Number((data.notListedLogins||[]).length).toLocaleString("he-IL");
      $("pushStatsMissingEmpty").hidden=!!(data.notListedLogins||[]).length;
      message(status,"");
    }catch(error){
      message(status,error.message||"טעינת הנתונים נכשלה",true);
    }
  }
  // Keep the dashboard current while its tab is open, and refresh when returning to it.
  let refreshTimer=null;
  function refreshIfVisible(){
    const panel=$("bannerTab");
    if(panel&&!panel.hidden&&!document.hidden)load();
  }
  refreshTimer=setInterval(refreshIfVisible,30000);
  document.addEventListener("visibilitychange",refreshIfVisible);
  window.addEventListener("focus",refreshIfVisible);
  window.addEventListener("pageshow",refreshIfVisible);

  return {load};
}
window.HershkopAdminPushStats={create};
})();