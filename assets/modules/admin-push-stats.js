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
      const unidentifiedList=$("pushStatsUnidentifiedList");
      unidentifiedList.replaceChildren();
      (data.unidentifiedDeviceIds||[]).forEach(deviceId=>{
        const item=document.createElement("li");
        item.textContent=deviceId;
        item.dir="ltr";
        item.style.textAlign="left";
        item.style.overflowWrap="anywhere";
        unidentifiedList.appendChild(item);
      });
      $("pushStatsUnidentifiedToggle").setAttribute("aria-expanded","false");
      $("pushStatsUnidentifiedDetails").hidden=!(data.unidentifiedDeviceIds||[]).length;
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

  $("pushStatsUnidentifiedToggle").addEventListener("click",()=>{
    const details=$("pushStatsUnidentifiedDetails");
    if(details.hidden)return;
    const open=$("pushStatsUnidentifiedToggle").getAttribute("aria-expanded")==="true";
    $("pushStatsUnidentifiedToggle").setAttribute("aria-expanded",String(!open));
    $("pushStatsUnidentifiedListWrap").hidden=open;
  });
  return {load};
}
window.HershkopAdminPushStats={create};
})();