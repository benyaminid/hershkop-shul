/* Shared loader lifecycle for standalone Hershkop-Shul pages. */
(function(){
  "use strict";
  function finishLoading(){document.documentElement.classList.remove("app-loading");}
  if(document.readyState==="complete") finishLoading();
  else window.addEventListener("load",finishLoading,{once:true});
})();
