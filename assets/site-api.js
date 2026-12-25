/* Shared same-origin JSON API client for standalone pages. */
(function(){
  "use strict";
  async function request(url,options={}){
    const response=await fetch(url,{
      ...options,
      credentials:"same-origin",
      cache:"no-store",
      headers:{"Content-Type":"application/json",...(options.headers||{})}
    });
    const data=await response.json().catch(()=>({}));
    if(!response.ok){
      const base=data.error||data.message||"הבקשה נכשלה";
      const reason=data.reason||data.details||data.cause;
      const path=String(url).split("?")[0];
      const error=new Error(base+(reason?" | סיבה: "+reason:"")+" (HTTP "+response.status+", "+path+")");
      error.status=response.status;error.reason=reason||null;error.url=path;throw error;
    }
    return data;
  }
  window.HershkopAPI={request};
})();
