(function(){
"use strict";
function create({$,api,message}){
 const root=$("screenManagerMsg");
 let state=null;
 let activeAgentCommandId=null;
 function render(){
  if(state?.key){
   const screenUrl=window.location.origin+"/screen.html#key="+state.key;
   $("screenSetupCommand").value='powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$env:USERPROFILE\\Downloads\\screen-setup.ps1" -ScreenUrl "'+screenUrl+'" -AgentKey "'+state.agentKey+'"';
  }
  const seen=Number(state?.lastSeen)||0,age=seen?Date.now()-seen:Infinity;
  $("screenConnection").textContent=age<150000?"מחובר עכשיו":seen?"לא התקבל דיווח מאז "+new Date(seen).toLocaleString("he-IL"):"טרם התקבל דיווח מהמחשב";
  $("screenConnection").className="notice"+(age<150000?"":" error");
  const display=state?.screenDisplay,shown=$("screenWhatShowing");
  if(shown){
   const displayAge=display?.loadedAt?Date.now()-Number(display.loadedAt):Infinity;
   shown.textContent=age>=150000?"אין דיווח חי מהמסך.":display?("מוצג כעת: "+(display.name||"ללא שם") +" ("+(display.type||"לא ידוע")+")\nמצב: "+(display.state||"לא ידוע")+(display.detail?"\nפרטים: "+display.detail:"")+"\nדיווח על התצוגה: "+(displayAge<120000?"עדכני":"ישן")+(display.loadedAt?" | "+new Date(display.loadedAt).toLocaleString("he-IL"):"")):"המחשב מחובר, אך עדיין לא התקבל דיווח על התוכן שמוצג.";
   shown.className="notice"+(age<150000&&display?.state==="שגיאה"?" error":"");
  }
 }
 function setPreview(id,media,emptyText){
  const box=$(id);box.replaceChildren();
  if(!media?.url){const empty=document.createElement("div");empty.className="screen-preview-empty";empty.textContent=emptyText;box.appendChild(empty);return}
  if(media.type==="application/pdf"){const pdf=document.createElement("div");pdf.className="screen-preview-empty";pdf.textContent="📄 קובץ PDF: "+(media.name||"מסמך PDF");box.appendChild(pdf);return}
  const img=document.createElement("img");img.src=media.url;img.alt=media.name||"תצוגת תמונה";img.loading="lazy";img.onerror=()=>{box.replaceChildren();const failed=document.createElement("div");failed.className="screen-preview-empty";failed.textContent="לא ניתן לטעון את התמונה";box.appendChild(failed)};box.appendChild(img);
 }
 function renderMedia(){
  const fixed=state?.media;
  $("screenMediaCurrent").style.whiteSpace="pre-line";
   const uploadedAt=Number(fixed?.uploadedAt);
   const uploadedText=uploadedAt?new Date(uploadedAt).toLocaleString("he-IL"):"לא ידוע";
   $("screenMediaCurrent").textContent=fixed?"שם התמונה: "+(fixed.name||"קובץ")+"\nתאריך העלאה: "+uploadedText:"לא הועלה קובץ עצמאי.";
  $("screenMediaDelete").hidden=!fixed;
  const fallback=state?.defaultMedia;
  $("screenDefaultCurrent").textContent=fallback?"תמונת ברירת מחדל: "+(fallback.name||"תמונה"):"לא הוגדרה תמונת ברירת מחדל.";
  $("screenDefaultDelete").hidden=!fallback;
  setPreview("screenDefaultPreview",fallback,"תמונת ברירת המחדל תופיע כאן לאחר העלאה.");
  const chosen=fixed||fallback;
  const caption=fixed?"התמונה העצמאית מוגדרת להצגה":fallback?"תמונת ברירת המחדל מוגדרת להצגה":"לא הוגדר תוכן להצגה.";
  $("screenCurrentCaption").textContent=caption;
  setPreview("screenCurrentPreview",chosen,"אין כרגע תמונה שמוגדרת להצגה במסך.");
 }
 async function loadNextAutoRemoval(){
  const target=$("screenAutoRemovalTime");
  try{
   const now=new Date();
   const localDate=(date)=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jerusalem",year:"numeric",month:"2-digit",day:"2-digit"}).format(date);
   const startDate=localDate(now);
   const endDate=localDate(new Date(now.getTime()+100*86400000));
   const params=new URLSearchParams({v:"1",cfg:"json",maj:"on",min:"off",mod:"off",nx:"off",c:"on",M:"on",s:"on",i:"on",geonameid:"293835",start:startDate,end:endDate,lg:"he"});
   const response=await fetch("https://www.hebcal.com/hebcal?"+params.toString());
   if(!response.ok)throw new Error("Hebcal HTTP "+response.status);
   const data=await response.json();
   const items=data.items||[];
   const next=items.filter(item=>item.category==="havdalah"&&item.date&&new Date(item.date)>now).sort((a,b)=>new Date(a.date)-new Date(b.date))[0];
   if(!next)throw new Error("No upcoming havdalah event in calendar range");
   const havdalah=new Date(next.date);
   const when=new Date(havdalah.getTime()+15*60*1000);
   const dateKey=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jerusalem",year:"numeric",month:"2-digit",day:"2-digit"}).format(havdalah);
   const holiday=items.find(item=>item.category==="holiday"&&item.date&&new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jerusalem",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(item.date))===dateKey&&!/ראש חודש|rosh chodesh/i.test((item.hebrew||"")+" "+(item.title||"")));
   const parsha=items.filter(item=>item.category==="parashat"&&item.date&&new Date(item.date)<=havdalah).sort((a,b)=>new Date(b.date)-new Date(a.date))[0];
   const occasion=holiday?(holiday.hebrew||holiday.title||"החג"):"שבת"+(parsha?" פרשת "+String(parsha.hebrew||parsha.title||"").replace(/^פרשת\s*/,"").replace(/^Parashat\s*/i,""):"");
   const hebrewParts=new Intl.DateTimeFormat("he-IL-u-ca-hebrew",{timeZone:"Asia/Jerusalem",day:"numeric",month:"long"}).formatToParts(when);
   const dayNumber=Number(hebrewParts.find(part=>part.type==="day")?.value);
   const monthName=(hebrewParts.find(part=>part.type==="month")?.value||"").replace(/^ב/,"");
   const hebrewLetters=(n)=>{
    if(n===15)return "טו";
    if(n===16)return "טז";
    const units=["","א","ב","ג","ד","ה","ו","ז","ח","ט"];
    const tens=["","","כ","ל"];
    return (tens[Math.floor(n/10)]||"")+units[n%10];
   };
   const letters=hebrewLetters(dayNumber);
   const hebrewDay=letters.length===1?letters+"׳":letters.slice(0,-1)+"״"+letters.slice(-1);
   const hebrewDate=hebrewDay+" "+monthName;
   const weekday=when.toLocaleDateString("he-IL",{timeZone:"Asia/Jerusalem",weekday:"long"}).replace(/^יום\s+/,"");
   target.textContent="התמונה תוסר אוטומטית ביום "+weekday+" "+hebrewDate+" בשעה "+when.toLocaleTimeString("he-IL",{timeZone:"Asia/Jerusalem",hour:"2-digit",minute:"2-digit"})+" (רבע שעה לאחר צאת "+occasion+" בקרית מלאכי).";
  }catch(error){
   console.error("Failed to load automatic screen image removal time:",error);
   target.textContent="לא ניתן לטעון את מועד ההסרה האוטומטית. נסה לרענן את הדף.";
  }
 }
 async function load(){
  const psCommand=$("screenPsCommand");
  if(psCommand)psCommand.value=String.raw`$ErrorActionPreference = "Continue"
$taskName = "Hershkop Shabbat Screen Agent"
$desktop = [Environment]::GetFolderPath("Desktop")
$dir = Join-Path $desktop "HershkopShabbatScreen"
$script = Join-Path $dir "screen-agent.ps1"
$log = Join-Path $dir "screen-agent.log"
"=== AGENT TASK ==="
$task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
if ($task) {
  $task | Select-Object TaskName,State | Format-List
  $task.Actions | Select-Object Execute,Arguments | Format-List
  Get-ScheduledTaskInfo -TaskName $taskName | Select-Object LastRunTime,LastTaskResult | Format-List
} else { "ERROR: Agent task not found" }
"=== EXPECTED FILES ==="
"Agent script exists: " + (Test-Path -LiteralPath $script)
"Agent log exists: " + (Test-Path -LiteralPath $log)
if (Test-Path -LiteralPath $script) { Get-Item $script | Select-Object FullName,Length,LastWriteTime | Format-List }
"=== RECENT LOG ==="
if (Test-Path -LiteralPath $log) { Get-Content -LiteralPath $log -Tail 25 } else { "No log yet" }`;

  root.hidden=true;
  try{
   state=await api("/api/admin/screen-config");
   if(!state.key){const bytes=new Uint8Array(32);crypto.getRandomValues(bytes);state.key=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");state.enabled=false;await save(false)}
   render();renderMedia();loadNextAutoRemoval();agentRefresh();refreshScreenStatus();setInterval(()=>{if(!document.hidden)refreshScreenStatus()},10000);
  }catch(e){message(root,"טעינת הגדרות המסך נכשלה: "+e.message,true)}
 }
 async function save(showMessage=true){
  try{await api("/api/admin/screen-config",{method:"PUT",body:JSON.stringify({key:state.key,enabled:state.enabled===true})});if(showMessage)message(root,"הגדרות המסך נשמרו.");render()}
  catch(e){if(showMessage)message(root,"שמירת הגדרות המסך נכשלה: "+e.message,true);throw e}
 }
 async function upload(slot,fileInputId){
  const file=$(fileInputId).files?.[0];if(!file)return;
  const isPdf=file.type==="application/pdf"||/\.pdf$/i.test(file.name);
  const isDefault=slot==="default";
  const allowedImage=["image/jpeg","image/png","image/webp","image/gif"].includes(file.type);
  if(isDefault&&(!allowedImage||isPdf)){message(root,"תמונת ברירת מחדל חייבת להיות JPG, PNG, WEBP או GIF.",true);$(fileInputId).value="";return}
  if(!isDefault&&!isPdf&&!allowedImage){message(root,"אפשר להעלות תמונה מסוג JPG, PNG, WEBP או GIF, או קובץ PDF.",true);$(fileInputId).value="";return}
  if(file.size<=0||file.size>(isPdf?20:10)*1024*1024){message(root,isPdf?"גודל קובץ PDF חייב להיות עד 20MB.":"גודל התמונה חייב להיות עד 10MB.",true);$(fileInputId).value="";return}
  const form=new FormData();form.append("file",file);
  const input=$(fileInputId);input.disabled=true;message(root,"מעלה "+(isDefault?"תמונת ברירת מחדל":"קובץ להצגה")+"...");
  try{
   const response=await fetch("/api/admin/screen-media"+(isDefault?"?slot=default":""),{method:"POST",credentials:"same-origin",body:form});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(data.error||"העלאת הקובץ נכשלה");
   state[isDefault?"defaultMedia":"media"]=data.media;renderMedia();message(root,isDefault?"תמונת ברירת המחדל נשמרה.":"הקובץ הועלה ונשמר.");
  }catch(e){message(root,"העלאת הקובץ נכשלה: "+e.message,true)}
  finally{input.disabled=false;input.value=""}
 }
 $("screenMediaFile").addEventListener("change",()=>upload("media","screenMediaFile"));
 $("screenDefaultFile").addEventListener("change",()=>upload("default","screenDefaultFile"));
 async function remove(slot){
  const isDefault=slot==="default",field=isDefault?"defaultMedia":"media",button=$(isDefault?"screenDefaultDelete":"screenMediaDelete");
  if(!state?.[field]||!confirm(isDefault?"להסיר את תמונת ברירת המחדל?":"להסיר את הקובץ העצמאי?"))return;
  button.disabled=true;message(root,"מסיר...");
  try{const response=await fetch("/api/admin/screen-media"+(isDefault?"?slot=default":""),{method:"DELETE",credentials:"same-origin"});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||"ההסרה נכשלה");state[field]=null;renderMedia();message(root,isDefault?"תמונת ברירת המחדל הוסרה.":"הקובץ העצמאי הוסר.");}
  catch(e){message(root,"ההסרה נכשלה: "+e.message,true)}
  finally{button.disabled=false}
 }

 async function refreshScreenStatus(){
  try{const latest=await api("/api/admin/screen-config");state={...state,...latest};render();}catch(e){const shown=$("screenWhatShowing");if(shown)shown.textContent="לא ניתן לטעון את מצב התצוגה: "+e.message;}
 }
 async function agentRefresh(){
  try{
   const data=await api("/api/admin/screen-agent");
   const lastSeen=Number(data.state?.lastSeen)||0;const age=lastSeen?Date.now()-lastSeen:Infinity;const connected=age>=0&&age<150000;$("screenAgentStatus").textContent=connected?"הסוכן החדש מחובר. דיווח אחרון: "+new Date(lastSeen).toLocaleString("he-IL"):lastSeen?"הסוכן אינו מחובר כרגע. דיווח אחרון: "+new Date(lastSeen).toLocaleString("he-IL"):"הסוכן עדיין לא התחבר. יש להתקין את קובץ ההתקנה החדש במחשב.";
   if(!activeAgentCommandId)$("screenAgentOutput").textContent="כאן תופיע תוצאה של פקודה חדשה שתשלח. תוצאות ישנות אינן מוצגות.";
  }catch(e){$("screenAgentStatus").textContent="טעינת מצב הסוכן נכשלה: "+e.message}
 }
 async function refreshAgentCommand(id,attempt=0){
  try{
   const data=await api("/api/admin/screen-agent"),item=(data.queue||[]).find(x=>x.id===id);
   if(!item){$("screenAgentStatus").textContent="הפקודה נשלחה, אך לא נמצאה בתור.";return}
   $("screenAgentOutput").textContent=(item.status==="complete"?"הפקודה הסתיימה":"סטטוס: "+item.status)+"\n"+item.command+"\n\n"+(item.output||"");
   $("screenAgentStatus").textContent=item.status==="complete"?"הפקודה הושלמה במחשב.":attempt>=15?"הפקודה עדיין לא הסתיימה. התוצאה הישנה לא תוצג במקומה.":"הפקודה ממתינה לביצוע או מתבצעת במחשב.";
   if(item.status!=="complete"&&attempt<30)setTimeout(()=>refreshAgentCommand(id,attempt+1),2000);
   else if(item.status==="complete")activeAgentCommandId=null;
  }catch(e){$("screenAgentStatus").textContent="בדיקת תוצאת הפקודה נכשלה: "+e.message}
 }
 async function queueAgent(command){
  try{
   const data=await api("/api/admin/screen-agent",{method:"POST",body:JSON.stringify({command})});
   $("screenAgentStatus").textContent="הפקודה נשלחה למחשב. מזהה: "+data.id;
   activeAgentCommandId=data.id;
   $("screenAgentOutput").textContent="ממתין לביצוע הפקודה החדשה...";
   refreshAgentCommand(data.id);
   return true;
  }catch(e){$("screenAgentStatus").textContent="שליחת הפקודה נכשלה: "+e.message;return false}
 }
 $("screenPsRun").addEventListener("click",async()=>{const field=$("screenPsCommand"),command=field.value.trim();if(command){$("screenAgentOutput").textContent="הפקודה נשלחה. ממתין לתוצאה חדשה...";if(await queueAgent(command))field.value="";}});
 $("screenPsClear").addEventListener("click",()=>{$("screenPsCommand").value="";$("screenPsCommand").focus();});
 $("screenAgentOutputClear").addEventListener("click",()=>{$("screenAgentOutput").textContent="";});
 $("screenAgentOutputCopy").addEventListener("click",async()=>{const output=$("screenAgentOutput").textContent||"";try{await navigator.clipboard.writeText(output);$("screenAgentStatus").textContent="תוכן חלונית הפלט הועתק."; }catch(e){const field=document.createElement("textarea");field.value=output;field.style.position="fixed";field.style.opacity="0";document.body.appendChild(field);field.select();const copied=document.execCommand("copy");field.remove();$("screenAgentStatus").textContent=copied?"תוכן חלונית הפלט הועתק.":"לא ניתן להעתיק את התוכן.";}});

 $("screenKioskStart").addEventListener("click",async()=>{try{await api("/api/admin/screen-config",{method:"PUT",body:JSON.stringify({key:state.key,enabled:true})});state.enabled=true;render()}catch(e){$( "screenAgentStatus").textContent="הפעלת תצוגת מסך שבת נכשלה: "+e.message;return}queueAgent("$profile = Join-Path $env:LOCALAPPDATA \"HershkopShabbatKiosk\"\n$procs = @(Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($profile) -and $_.CommandLine -match '--kiosk' })\nif ($procs.Count -eq 0) {\n  $lnk = Join-Path ([Environment]::GetFolderPath(\"Startup\")) \"Hershkop Shabbat Screen.lnk\"\n  if (-not (Test-Path $lnk)) { throw \"Startup shortcut not found\" }\n  Start-Process $lnk\n  Start-Sleep -Seconds 3\n  $procs = @(Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($profile) -and $_.CommandLine -match '--kiosk' })\n}\nAdd-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class KioskFocus { [DllImport(\"user32.dll\")] public static extern bool SetForegroundWindow(IntPtr hWnd); [DllImport(\"user32.dll\")] public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow); }' -ErrorAction SilentlyContinue\n$ws = New-Object -ComObject WScript.Shell\n$focused = $false\nfor ($try = 0; $try -lt 12 -and -not $focused; $try++) {\n  foreach ($p in $procs) {\n    $gp = Get-Process -Id $p.ProcessId -ErrorAction SilentlyContinue\n    if ($gp -and $gp.MainWindowHandle -ne 0) {\n      [KioskFocus]::ShowWindowAsync($gp.MainWindowHandle, 9) | Out-Null\n      $focused = $ws.AppActivate([int]$gp.Id)\n      if (-not $focused) { $focused = [KioskFocus]::SetForegroundWindow($gp.MainWindowHandle) }\n      if ($focused) { break }\n    }\n  }\n  if (-not $focused) { Start-Sleep -Milliseconds 700 }\n}\nif ($focused) { \"חלון הקיוסק הועבר לחזית.\" } else { \"Chrome kiosk is running, but Windows did not allow foreground activation. Try clicking the screen once.\" }");});
 $("screenAgentCheck").addEventListener("click",()=>queueAgent(String.raw`$ErrorActionPreference = "Continue"
$taskName = "Hershkop Shabbat Screen Agent"
$desktop = [Environment]::GetFolderPath("Desktop")
$dir = Join-Path $desktop "HershkopShabbatScreen"
$log = Join-Path $dir "screen-agent.log"

"\`n=== SCHEDULED TASK ==="
$task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
if ($task) {
    $task | Select-Object TaskName, State | Format-List
    Get-ScheduledTaskInfo -TaskName $taskName |
        Select-Object LastRunTime, LastTaskResult, NextRunTime | Format-List
    $task.Actions | Format-List *
} else {
    "AGENT TASK NOT FOUND"
}

"\`n=== AGENT FILES ==="
"Directory: $dir"
Get-ChildItem $dir -ErrorAction SilentlyContinue |
    Select-Object Name, Length, LastWriteTime | Format-Table -AutoSize

"\`n=== AGENT LOG ==="
if (Test-Path $log) {
    Get-Content $log -Tail 30
} else {
    "LOG FILE NOT FOUND: $log"
}

"\`n=== START AGENT TASK ==="
if ($task) {
    Start-ScheduledTask -TaskName $taskName
    Start-Sleep -Seconds 5
    Get-ScheduledTask -TaskName $taskName | Select-Object TaskName, State | Format-List
    Get-ScheduledTaskInfo -TaskName $taskName |
        Select-Object LastRunTime, LastTaskResult | Format-List
}
`));
 $("screenAgentRestart").addEventListener("click",()=>queueAgent("$taskName = \"Hershkop Shabbat Screen Agent\"\n$task = Get-ScheduledTask -TaskName $taskName -ErrorAction Stop\n$scriptPath = Join-Path ([Environment]::GetFolderPath(\"Desktop\")) \"HershkopShabbatScreen\\screen-agent.ps1\"\nif (-not (Test-Path -LiteralPath $scriptPath)) { throw \"Agent script missing: $scriptPath\" }\nStop-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue\nStart-ScheduledTask -TaskName $taskName\nStart-Sleep -Seconds 5\nGet-ScheduledTask -TaskName $taskName | Select-Object TaskName,State | Format-List\nGet-ScheduledTaskInfo -TaskName $taskName | Select-Object LastRunTime,LastTaskResult | Format-List\n\"Wake tasks were not modified.\""));
 $("screenTaskbarFix").addEventListener("click",()=>queueAgent(String.raw`$ErrorActionPreference = "Stop"
$path = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StuckRects3"
if (-not (Test-Path $path)) { throw "Taskbar settings registry key not found." }
$settings = (Get-ItemProperty -Path $path -Name Settings -ErrorAction Stop).Settings
if ($settings.Length -le 8) { throw "Unexpected taskbar settings data." }
$build = [Environment]::OSVersion.Version.Build
$value = if ($build -ge 22000) { 0x7B } else { 0x03 }
$settings[8] = [byte]$value
Set-ItemProperty -Path $path -Name Settings -Value $settings
"Windows build: $build"
"Auto-hide byte set to: $value"
"Restarting Windows Explorer to apply the taskbar setting..."
Get-Process explorer -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 2
Start-Process explorer.exe
"Taskbar auto-hide setting applied. Chrome kiosk should remain open."`));
 $("screenKioskStop").addEventListener("click",()=>queueAgent("__KIOSK_STOP__"));
 $("screenAgentRefresh").addEventListener("click",agentRefresh);
 const reloadButton=$("screenReload");
 if(reloadButton)reloadButton.addEventListener("click",async()=>{reloadButton.disabled=true;message(root,"שולח הוראת רענון למסך...");try{const response=await fetch("/api/admin/screen-refresh",{method:"POST",credentials:"same-origin"});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||"שליחת ההוראה נכשלה");message(root,"הוראת הרענון נשלחה. המסך במחשב אמור להיטען מחדש בתוך כמה שניות.");}catch(e){message(root,"רענון המסך נכשל: "+e.message,true)}finally{reloadButton.disabled=false}});
 setInterval(()=>{if(!document.hidden)agentRefresh()},20000);
 $("screenMediaDelete").addEventListener("click",()=>remove("media"));
 $("screenDefaultDelete").addEventListener("click",()=>remove("default"));
 return {load};
}
window.HershkopAdminScreen={create};
})();