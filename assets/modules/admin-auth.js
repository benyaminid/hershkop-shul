(function(){
"use strict";
function create({$,api,message,showLogin,showApp,load,onLogout}){
async function initializeGoogleAdminLogin(){
 try{
  const configResponse=await fetch("/api/family/auth/config",{credentials:"same-origin",cache:"no-store"});
  const config=await configResponse.json();
  if(!configResponse.ok||!config.clientId||!config.nonce)throw new Error("התחברות Google אינה זמינה כרגע."+(config.code?" | קוד אבחון: "+config.code:""));
  const script=document.createElement("script");script.src="https://accounts.google.com/gsi/client";script.async=true;script.defer=true;
  script.onload=()=>{
   if(!window.google?.accounts?.id){message($("loginMsg"),"לא ניתן לטעון התחברות Google.",true);return}
   google.accounts.id.initialize({client_id:config.clientId,nonce:config.nonce,callback:async response=>{
    const button=$("googleSignInButton");button.style.opacity=".55";
    try{
     const result=await api("/api/family/auth/google",{method:"POST",body:JSON.stringify({credential:response.credential,nonce:config.nonce})});
     const session=await api("/api/family/auth/session");
     if(result.role!=="ADMIN")throw new Error("השרת אימת את Google אך החזיר תפקיד שאינו מנהל: "+String(result.role||"לא ידוע"));
     if(!session.authenticated||session.role!=="ADMIN")throw new Error("ההתחברות נשמרה בשרת, אך בדיקת ההפעלה נכשלה. authenticated="+String(!!session.authenticated)+", role="+String(session.role||"null")+", email="+String(session.email||"לא זוהה")+". יש לבדוק את עוגיית ההתחברות בדפדפן.");
     message($("loginMsg"),"");showApp();
     try{await load()}catch(loadError){showApp();message($("listMsg"),"ההתחברות כמנהל הצליחה, אך טעינת נתוני הניהול נכשלה: "+loadError.message,true)}
    }catch(error){showLogin(error.message);button.style.opacity="1";initializeGoogleAdminLogin()}
   }});
   google.accounts.id.renderButton($("googleSignInButton"),{type:"standard",theme:"filled_black",size:"large",text:"signin_with",shape:"rectangular",locale:"he",width:280});
  };
  script.onerror=()=>message($("loginMsg"),"טעינת Google נכשלה. בדוק את החיבור ונסה שוב.",true);
  document.head.appendChild(script);
 }catch(error){message($("loginMsg"),error.message||"לא ניתן להתחבר כרגע.",true)}
}
$("logout").addEventListener("click",async()=>{
  try{
    await api("/api/family/auth/logout",{method:"POST",body:"{}"});
    pending.clear();pendingNew=[];location.replace("/");
  }catch(err){message($("listMsg"),"היציאה נכשלה: "+err.message,true)}
});
 async function start(){
  try{
   const session=await api("/api/family/auth/session");
   if(session.authenticated&&session.role==="ADMIN"){
    showApp();
    try{await load()}catch(error){showApp();message($("listMsg"),"החשבון אומת כמנהל, אך טעינת הנתונים נכשלה: "+error.message,true)}
    return;
   }
   showLogin(session.authenticated
    ?"החשבון מחובר, אך השרת החזיר תפקיד שאינו מנהל: "+String(session.role||"לא ידוע")+"."
    :"לא נמצאה בדפדפן התחברות פעילה. יש להתחבר באמצעות חשבון Google שהוגדר כמנהל.");
  }catch(error){
   showLogin("בדיקת ההתחברות מול השרת נכשלה: "+String(error.message||error));
  }
  initializeGoogleAdminLogin();
 }
 return {start};
}
window.HershkopAdminAuth={create};
})();
