(function(){
"use strict";
function create({$,api,message}){
  const status=$("pushStatsMsg");
  async function load(){
    message(status,"טוען נתוני התראות...");
    try{
      const data=await api("/api/admin/push-stats");
      $("pushStatsRate").textContent=Number(data.percentage).toLocaleString("he-IL")+"%";
      $("pushStatsEnabled").textContent=Number(data.enabledPeople).toLocaleString("he-IL");
      $("pushStatsTotal").textContent=Number(data.totalPeople).toLocaleString("he-IL");
      $("pushStatsDevices").textContent=Number(data.activeSubscriptions).toLocaleString("he-IL");
      $("pushStatsPermission").textContent=Number(data.browserPermissionGranted).toLocaleString("he-IL");
      $("pushStatsRegistered").textContent=Number(data.completedRegistration).toLocaleString("he-IL");
      $("pushStatsUnlinked").textContent=Number(data.unlinkedDevices).toLocaleString("he-IL");
      const list=$("pushStatsNames");
      list.replaceChildren();
      (data.enabledNames||[]).forEach(person=>{
        const item=document.createElement("li");
        item.textContent=person.name;
        list.appendChild(item);
      });
      $("pushStatsNamesCount").textContent=Number(data.enabledPeople).toLocaleString("he-IL");
      $("pushStatsNamesEmpty").hidden=!!(data.enabledNames||[]).length;
      message(status,"");
    }catch(error){
      message(status,error.message||"טעינת הנתונים נכשלה",true);
    }
  }
  return {load};
}
window.HershkopAdminPushStats={create};
})();