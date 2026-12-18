(function(){
"use strict";
function create({$,api,message,escapeHtml}){
function requestsMessage(text,error=false){message($("requestsMsg"),text,error)}
function renderRequests(rows){
 const root=$("requestsList");
 const isComplete=r=>Array.isArray(r.items)&&r.items.length>0&&r.items.every(it=>it.status==="approved"||it.status==="cancelled");
 const inProgress=rows.filter(r=>!isComplete(r));
 const completed=rows.filter(isComplete);
 $("ordersCount").textContent=String(inProgress.length);
 // Preserve expanded order panels while refreshing the list after an action.
 const expandedDetails=Array.from(root.querySelectorAll("details[open]")).map(details=>details.querySelector("summary")?.textContent?.replace(/\\s+/g," ").trim()).filter(Boolean);
 const expandedCounts=new Map();
 expandedDetails.forEach(label=>expandedCounts.set(label,(expandedCounts.get(label)||0)+1));
 function restoreExpandedDetails(){
  const remaining=new Map(expandedCounts);
  root.querySelectorAll("details").forEach(details=>{
   const label=details.querySelector("summary")?.textContent?.replace(/\\s+/g," ").trim();
   const count=remaining.get(label)||0;
   if(count>0){details.open=true;remaining.set(label,count-1)}
  });
 }
 function renderGroups(source,emptyText){
  if(!source.length)return '<div class="empty">'+emptyText+'</div>';
  const groups=new Map();
  source.forEach(r=>{
   const dt=r.createdAt?new Date(r.createdAt):null;
   const validDate=dt&&!Number.isNaN(dt.getTime());
   const day=validDate?dt.getFullYear()+"-"+String(dt.getMonth()+1).padStart(2,"0")+"-"+String(dt.getDate()).padStart(2,"0"):"ללא תאריך";
   const applicant=String(r.customerName||"ללא שם").trim()||"ללא שם";
   const key=day+"|"+applicant.normalize("NFKC").replace(/\\s+/g," ").toLowerCase();
   if(!groups.has(key))groups.set(key,{day,dt:validDate?dt:null,applicant,requests:[]});
   groups.get(key).requests.push(r);
  });
  const ordered=Array.from(groups.values()).sort((a,b)=>String(b.day).localeCompare(String(a.day))||a.applicant.localeCompare(b.applicant,"he"));
  return ordered.map(group=>{
   const dateLabel=group.dt?group.dt.toLocaleDateString("he-IL",{day:"numeric",month:"long",year:"numeric"}):"תאריך לא ידוע";
   const total=group.requests.reduce((sum,r)=>sum+(Number(r.total)||0),0);
   const itemCount=group.requests.reduce((sum,r)=>sum+(r.items||[]).length,0);
   const orders=group.requests.map(r=>{
    const dt=r.createdAt?new Date(r.createdAt):null;
    const time=dt&&!Number.isNaN(dt.getTime())?dt.toLocaleTimeString("he-IL",{hour:"2-digit",minute:"2-digit"}):"";
    const items=(r.items||[]).map((it,i)=>{
     const done=it.status==="approved",cancelled=it.status==="cancelled",busy=it.status==="processing";
     const details=escapeHtml(it.qty)+" יח׳ · "+escapeHtml(it.price)+" הרשקלים ליחידה"+(done?" · אושר, מלאי: "+escapeHtml(it.stockBefore)+" ← "+escapeHtml(it.stockAfter):"");
     const status=done?'<span style="color:#8bd5a5;font-weight:700">אושר ✓</span>':cancelled?'<span class="muted">בוטל</span>':'<div class="actions" style="margin:0"><button type="button" data-request-approve="'+escapeHtml(r.id)+'" data-request-index="'+i+'" '+(busy?'disabled':'')+'>'+(busy?'בטיפול...':'אישור והפחתה מהמלאי')+'</button><button type="button" class="secondary" data-request-cancel="'+escapeHtml(r.id)+'" data-request-index="'+i+'" '+(busy?'disabled':'')+'>ביטול</button></div>';
     return '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 0;border-top:1px solid var(--line)"><div><strong>'+escapeHtml(it.name)+'</strong><div class="muted" style="margin:0">'+details+'</div></div>'+status+'</div>';
    }).join("");
    return '<section style="border-top:1px solid var(--line);padding-top:12px;margin-top:12px"><div class="topline"><strong>הזמנה'+(time?' · '+escapeHtml(time):'')+'</strong><strong>'+escapeHtml(r.total)+' הרשקלים</strong></div>'+(r.notes?'<p class="muted" style="margin:6px 0">הערות: '+escapeHtml(r.notes)+'</p>':'')+items+'</section>';
   }).join("");
   return '<details class="panel" style="margin:8px 0;padding:12px 14px"><summary style="cursor:pointer;list-style-position:inside"><div style="display:inline-flex;vertical-align:middle;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;width:calc(100% - 22px)"><div><strong>'+escapeHtml(group.applicant)+'</strong><div class="muted" style="margin:0;font-size:.84rem">'+escapeHtml(dateLabel)+'</div></div><div style="text-align:left"><strong>'+total.toLocaleString("he-IL")+' הרשקלים</strong><div class="muted" style="margin:0;font-size:.82rem">'+group.requests.length+' הזמנות · '+itemCount+' פריטים</div></div></div></summary><div style="padding-top:8px">'+orders+'</div></details>';
  }).join("");
 }
 root.innerHTML=
  '<details style="margin-top:8px"><summary style="cursor:pointer;font-weight:800;color:#f2c75c;padding:10px 2px">בטיפול ('+inProgress.length+')</summary><div id="inProgressOrders">'+renderGroups(inProgress,"אין הזמנות בטיפול.")+'</div></details>'+
  '<details style="margin-top:8px"><summary style="cursor:pointer;font-weight:800;color:#f2c75c;padding:10px 2px">הזמנות שהושלמו ('+completed.length+')</summary><div id="completedOrders">'+renderGroups(completed,"אין הזמנות שהושלמו.")+'</div></details>';
 restoreExpandedDetails();
}
async function loadRequests(){
 try{const data=await api("/api/order-requests");renderRequests(data.requests||[]);}
 catch(e){requestsMessage("טעינת הבקשות נכשלה: "+e.message,true)}
}
async function approveRequest(id,index,button){
 if(!confirm("לאשר את המוצר ולהפחית את הכמות המבוקשת מהמלאי?"))return;
 button.disabled=true;button.textContent="מעדכן מלאי...";
 try{
  const data=await api("/api/order-requests",{method:"PATCH",body:JSON.stringify({id,index})});
  requestsMessage("המלאי עודכן: "+data.updated.name+" · "+data.updated.before+" ← "+data.updated.after);
  await loadRequests();
 }catch(e){requestsMessage("האישור נכשל: "+e.message,true);button.disabled=false;button.textContent="אישור והפחתה מהמלאי"}
}
$("requestsRefresh").addEventListener("click",loadRequests);
$("requestsList").addEventListener("click",e=>{
 const approve=e.target.closest("button[data-request-approve]");
 if(approve){approveRequest(approve.dataset.requestApprove,Number(approve.dataset.requestIndex),approve);return}
 const cancel=e.target.closest("button[data-request-cancel]");
 if(cancel)cancelRequest(cancel.dataset.requestCancel,Number(cancel.dataset.requestIndex),cancel);
});
async function cancelRequest(id,index,button){
 if(!confirm("לבטל את פריט הבקשה? לא יבוצע שינוי במלאי."))return;
 button.disabled=true;button.textContent="מבטל...";
 try{await api("/api/order-requests",{method:"PATCH",body:JSON.stringify({id,index,action:"cancel"})});requestsMessage("הבקשה בוטלה. המלאי לא שונה.");await loadRequests()}
 catch(e){requestsMessage("ביטול הבקשה נכשל: "+e.message,true);button.disabled=false;button.textContent="ביטול"}
}
async function loadManagers(){
 const root=$("managersList"),status=$("managersMsg");
 message(status,"טוען רשימת מנהלים...");
 root.replaceChildren();
 try{
  const data=await api("/api/family/admin/managers");
  const emails=Array.isArray(data.managers)?data.managers:[];
  message(status,emails.length?"נמצאו "+emails.length+" מנהלים פעילים.":"לא נמצאו מנהלים פעילים.");
  emails.forEach(email=>{
   const row=document.createElement("div");
   row.className="manager-email";
   row.textContent=email;
   root.appendChild(row);
  });
 }catch(error){message(status,error.message,true)}
}
$("managerAddForm").addEventListener("submit",async event=>{
 event.preventDefault();
 const raw=$("managerEmails").value.trim();
 const emails=raw.split(/[,;\s]+/).map(value=>value.trim()).filter(Boolean);
 const button=$("managerAddButton");
 if(!emails.length){message($("managersMsg"),"הזן לפחות כתובת מייל אחת.",true);return}
 button.disabled=true;message($("managersMsg"),"מוסיף מנהלים...");
 try{
  const result=await api("/api/family/admin/managers",{method:"POST",body:JSON.stringify({emails})});
  $("managerEmails").value="";
  const added=result.added||[],existing=result.alreadyActive||[];
  let summary=added.length?"נוספו "+added.length+" מנהלים: "+added.join(", ")+". ":"";
  if(existing.length)summary+="כבר היו פעילים: "+existing.join(", ")+".";
  message($("managersMsg"),summary||"לא בוצעו שינויים.");
  await loadManagers();
  if(summary)message($("managersMsg"),summary);
 }catch(error){message($("managersMsg"),error.message,true)}
 finally{button.disabled=false}
});
$("managersRefresh").addEventListener("click",loadManagers);

function stockRequestsMessage(text,error=false){message($("stockRequestsMsg"),text,error)}
function renderStockRequests(rows){const root=$("stockRequestsList");$("stockRequestsCount").textContent=String(rows.length);if(!rows.length){root.innerHTML='<div class="empty">אין בקשות חידוש מלאי פתוחות.</div>';return}root.innerHTML=rows.map(r=>{const dt=r.createdAt?new Date(r.createdAt):null;const when=dt&&!Number.isNaN(dt.getTime())?dt.toLocaleString("he-IL"):"";return '<div class="item" style="cursor:default"><div class="itemmain"><strong>'+escapeHtml(r.name)+'</strong><small>נשלח: '+escapeHtml(when)+'</small></div><button type="button" data-stock-done="'+escapeHtml(r.id)+'">סימון כחודש</button></div>'}).join("")}
async function loadStockRequests(){try{const data=await api("/api/stock-requests");renderStockRequests(data.requests||[]);stockRequestsMessage("נטענו "+(data.requests||[]).length+" בקשות פתוחות.")}catch(e){stockRequestsMessage("טעינת בקשות חידוש המלאי נכשלה: "+e.message,true)}}
$("stockRequestsRefresh").addEventListener("click",loadStockRequests);
$("stockRequestsList").addEventListener("click",async e=>{const b=e.target.closest("button[data-stock-done]");if(!b)return;b.disabled=true;try{await api("/api/stock-requests",{method:"PATCH",body:JSON.stringify({id:b.dataset.stockDone,action:"complete"})});await loadStockRequests()}catch(err){stockRequestsMessage("עדכון הבקשה נכשל: "+err.message,true);b.disabled=false}});
 return {loadRequests,loadStockRequests,loadManagers};
}
window.HershkopAdminOrders={create};
})();
