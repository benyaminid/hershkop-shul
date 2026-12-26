const CACHE="hershkop-shul-v307";
const CORE=["./","./manifest.webmanifest"];
self.addEventListener("install",event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)));self.skipWaiting()});
self.addEventListener("activate",event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))));self.clients.claim()});
self.addEventListener("fetch",event=>{const requestUrl=new URL(event.request.url);if(event.request.method!=="GET"||requestUrl.origin!==self.location.origin||requestUrl.pathname.startsWith("/api/"))return;event.respondWith(fetch(event.request).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy))}return response}).catch(()=>caches.match(event.request).then(response=>response||caches.match("./"))))});
self.addEventListener("push",event=>{event.waitUntil((async()=>{
  let messages=[];
  try{
    const sub=await self.registration.pushManager.getSubscription();
    if(sub){
      const response=await fetch("/api/push/inbox",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({endpoint:sub.endpoint}),cache:"no-store"});
      if(response.ok){const data=await response.json();if(Array.isArray(data.messages))messages=data.messages}
    }
  }catch(e){}
  if(!messages.length)messages=[{cat:"general",title:"הרשקופ-שול",body:"יש עדכון חדש באתר",url:"/"}];
  if(messages.length>3)messages=[{cat:"general",title:"הרשקופ-שול",body:"יש "+messages.length+" עדכונים חדשים באתר",url:"/"}];
  await Promise.all(messages.map((m,i)=>self.registration.showNotification(String(m.title||"הרשקופ-שול"),{
    body:String(m.body||""),tag:(m.cat||"general")+"-"+i,dir:"rtl",lang:"he",vibrate:[250,120,250],
    ...(Array.isArray(m.actions)&&m.actions.length?{actions:m.actions.slice(0,2)}:{}),
    data:{...(m.data&&typeof m.data==="object"?m.data:{}),url:m.url||(m.data&&m.data.url)||"/"}
  })));
})())});
self.addEventListener("notificationclick",event=>{
  const notification=event.notification;
  const data=notification.data||{};
  notification.close();
  if(data.kind==="birthday-aliyah-request"&&event.action==="birthday-aliyah-approve"){
    event.waitUntil((async()=>{
      try{
        const sub=await self.registration.pushManager.getSubscription();
        if(!sub)return;
        const response=await fetch("/api/push/birthday-aliyah-response",{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({endpoint:sub.endpoint,requestId:data.requestId,token:data.token}),
          cache:"no-store"
        });
        const result=await response.json().catch(()=>({}));
        await self.registration.showNotification(response.ok?"בקשת העלייה אושרה":"לא ניתן לאשר את בקשת העלייה",{
          body:response.ok?"אישרת את בקשת העלייה לתורה לשבת הקרובה.":(result.error||"נסה שוב או פנה למנהל האתר."),
          tag:"birthday-aliyah-approved-"+data.requestId,
          dir:"rtl",lang:"he",vibrate:[200,100,200],data:{url:"/aliyot.html"}
        });
      }catch(e){}
    })());
    return;
  }
  if(data.kind==="aliyah-confirmation"&&(event.action==="aliyah-yes"||event.action==="aliyah-no")){
    event.waitUntil((async()=>{
      try{
        const sub=await self.registration.pushManager.getSubscription();
        if(!sub)return;
        const response=await fetch("/api/push/aliyah-response",{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({endpoint:sub.endpoint,week:data.week,personId:data.personId,token:data.token,response:event.action==="aliyah-yes"?"YES":"NO"}),
          cache:"no-store"
        });
        const result=await response.json().catch(()=>({}));
        await self.registration.showNotification(response.ok?"תשובתך נשמרה":"לא ניתן לשמור את התשובה",{
          body:response.ok?(event.action==="aliyah-yes"?"סימנת שאתה מעוניין בעלייה לתורה.":"סימנת שאינך מעוניין בעלייה לתורה."):(result.error||"נסה שוב או פנה לגבאי."),
          tag:"aliyah-response-"+data.week+"-"+data.personId,
          dir:"rtl",lang:"he",vibrate:[200,100,200],data:{url:"/aliyot.html"}
        });
        const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});
        for(const client of windows){if(client.url.startsWith(self.location.origin))client.postMessage({type:"ALIYAH_RESPONSE_UPDATED",week:data.week,personId:data.personId})}
      }catch(e){}
    })());
    return;
  }
  const target=new URL(data.url||"/",self.location.origin).href;
  event.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(list=>{
    for(const client of list){if(client.url.startsWith(self.location.origin)&&"focus"in client){return client.focus().then(()=>"navigate"in client?client.navigate(target):null)}}
    return self.clients.openWindow(target)
  }));
});
