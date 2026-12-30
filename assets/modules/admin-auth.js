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
     if(result.role!=="ADMIN"||session.role!=="ADMIN")throw new Error("חשבון Google זה אינו מוגדר כמנהל באתר.");
     message($("loginMsg"),"");showApp();await load();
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
   if(session.authenticated&&session.role==="ADMIN"){showApp();await load();return}
   showLogin();
  }catch{showLogin()}
  initializeGoogleAdminLogin();
 }
 return {start};
}
window.HershkopAdminAuth={create};
})();
