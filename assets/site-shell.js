/* Shared loading and navigation lifecycle for standalone Hershkop-Shul pages. */
(function(){
  "use strict";
  function finishLoading(){document.documentElement.classList.remove("app-loading");}
  if(document.readyState==="complete")finishLoading();
  else window.addEventListener("load",finishLoading,{once:true});
  (function(){
  "use strict";
  var header=document.querySelector(".site-header");
  if(!header)return;
  var burger=header.querySelector(".site-burger");
  var backdrop=document.querySelector(".site-menu-backdrop");
  if(!burger)return;
  function setOpen(open){
    header.classList.toggle("open",open);
    if(backdrop)backdrop.classList.toggle("show",open);
    document.documentElement.classList.toggle("site-menu-open",open);
    burger.setAttribute("aria-expanded",open?"true":"false");
    burger.setAttribute("aria-label",open?"סגירת תפריט":"פתיחת תפריט");
    burger.textContent=open?"×":"☰";
  }
  burger.addEventListener("click",function(){setOpen(!header.classList.contains("open"))});
  if(backdrop)backdrop.addEventListener("click",function(){setOpen(false)});
  header.querySelectorAll(".site-nav a").forEach(function(link){link.addEventListener("click",function(){setOpen(false)})});
  document.addEventListener("keydown",function(event){if(event.key==="Escape")setOpen(false)});
  window.addEventListener("pageshow",function(){setOpen(false)});
})();
})();
