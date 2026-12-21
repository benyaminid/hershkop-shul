(function(){
"use strict";
function create({$,api,message}){
  const button=$("pushStatsRefresh"),status=$("pushStatsMsg");
  async function load(){
    button.disabled=true;
    message(status,"טוען נתוני התראות...");
    try{
      const data=await api("/api/admin/push-stats");
      $("pushStatsRate").textContent=data.percentage+"%";
      $("pushStatsEnabled").textContent=Number(data.enabledPeople).toLocaleString("he-IL");
      $("pushStatsTotal").textContent=Number(data.totalPeople).toLocaleString("he-IL");
      $("pushStatsDevices").textContent=Number(data.activeDevices).toLocaleString("he-IL");
      $("pushStatsAdmins").textContent=Number(data.enabledAdmins).toLocaleString("he-IL");
      $("pushStatsUnlinked").textContent=Number(data.unlinkedDevices).toLocaleString("he-IL");
      $("pushStatsUpdated").textContent="עודכן: "+new Date(data.updatedAt).toLocaleString("he-IL");
      message(status,"");
    }catch(error){
      message(status,error.message||"טעינת הנתונים נכשלה",true);
    }finally{button.disabled=false}
  }
  button.addEventListener("click",load);
  return {load};
}
window.HershkopAdminPushStats={create};
})();