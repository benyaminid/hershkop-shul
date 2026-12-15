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
    if(!response.ok)throw Error(data.error||"שגיאה");
    return data;
  }
  window.HershkopAPI={request};
})();
