(function(){
"use strict";
function create({$,api,message}){
 let globalDiscount=0;
async function loadDiscount(){const data=await api("/api/admin/discount");globalDiscount=Number(data.discount)||0;$("globalDiscount").value=String(globalDiscount);$("discountMinPrice").value=String(Number(data.minProductPrice)||0);$("discountDurationHours").value=String(Number(data.durationHours)||24)}
async function saveDiscount(){const raw=$("globalDiscount").value.trim(),minRaw=$("discountMinPrice").value.trim(),hoursRaw=$("discountDurationHours").value.trim(),minProductPrice=minRaw===""?0:Number(minRaw),durationHours=Number(hoursRaw);if(!/^\d{1,2}$/.test(raw)||Number(raw)>99){message($("discountMsg"),"יש להזין אחוז הנחה שלם בין 0 ל-99.",true);return}if(!Number.isFinite(minProductPrice)||minProductPrice<0||minProductPrice>100000){message($("discountMsg"),"יש להזין מחיר מינימום תקין שאינו שלילי.",true);return}if(!Number.isInteger(durationHours)||durationHours<1||durationHours>8760){message($("discountMsg"),"יש להזין משך הנחה שלם בין 1 ל-8760 שעות.",true);return}const button=$("saveGlobalDiscount");button.disabled=true;message($("discountMsg"),"שומר את ההגדרות...");try{const data=await api("/api/admin/discount",{method:"PUT",body:JSON.stringify({discount:Number(raw),minProductPrice,durationHours})});globalDiscount=Number(data.discount)||0;$("globalDiscount").value=String(globalDiscount);$("discountMinPrice").value=String(Number(data.minProductPrice)||0);$("discountDurationHours").value=String(Number(data.durationHours)||durationHours);message($("discountMsg"),"נשמרו ההגדרות. ההנחה תסתיים אוטומטית בעוד "+durationHours+" שעות.")}catch(error){message($("discountMsg"),"שמירת ההגדרות נכשלה: "+error.message,true)}finally{button.disabled=false}}
$("saveGlobalDiscount").addEventListener("click",saveDiscount);
 return {loadDiscount};
}
window.HershkopAdminDiscount={create};
})();
