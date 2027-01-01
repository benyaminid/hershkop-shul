(function(){
"use strict";
function create({$,api,message}){
 const root=$("screenManagerMsg");
 let state=null;
 let activeAgentCommandId=null;
 function render(){
  $("screenEnabled").checked=state?.enabled===true;
  if(state?.key){
   const screenUrl=window.location.origin+"/screen.html#key="+state.key;
   $("screenSetupCommand").value='powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$env:USERPROFILE\\Downloads\\screen-setup.ps1" -ScreenUrl "'+screenUrl+'" -AgentKey "'+state.agentKey+'"';
  }
  const seen=Number(state?.lastSeen)||0,age=seen?Date.now()-seen:Infinity;
  $("screenConnection").textContent=age<150000?"מחובר עכשיו":seen?"לא התקבל דיווח מאז "+new Date(seen).toLocaleString("he-IL"):"טרם התקבל דיווח מהמחשב";
  $("screenConnection").className="notice"+(age<150000?"":" error");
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
Write-Output "=== AGENT TASK REPAIR ==="
$task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
if (-not $task) {
    Write-Output "ERROR: Agent scheduled task was not found. No changes made."
    return
}
$action = $task.Actions | Select-Object -First 1
$exe = [string]$action.Execute
$args = [string]$action.Arguments
Write-Output ("TASK: " + $task.TaskName)
Write-Output ("TASK STATE: " + $task.State)
Write-Output ("EXECUTABLE PATH: " + $exe)
Write-Output ("RAW ARGUMENTS: " + $args)
$scriptPath = $null
if ($args -match '(?i)-File\\s+"([^"]+\\.ps1)"') { $scriptPath = $Matches[1] }
elseif ($args -match '(?i)-File\\s+([^\\s]+\\.ps1)') { $scriptPath = $Matches[1].Trim('"') }
if (-not $scriptPath) {
    Write-Output "ERROR: Could not extract the PS1 script path from task arguments. No changes made."
    return
}
Write-Output ("SCRIPT FULL PATH: " + $scriptPath)
$scriptExists = Test-Path -LiteralPath $scriptPath -PathType Leaf
Write-Output ("SCRIPT FILE EXISTS: " + $scriptExists)
if (-not $scriptExists) {
    Write-Output "ERROR: The agent script is missing at the registered path. Task was not restarted and no files or wake tasks were changed."
    Write-Output "The path above identifies exactly which installation location needs repair."
    return
}
if (-not (Test-Path -LiteralPath $exe)) {
    $resolvedExe = Join-Path $env:SystemRoot "System32\\WindowsPowerShell\\v1.0\\powershell.exe"
    if (Test-Path $resolvedExe) {
        $exe = $resolvedExe
        Write-Output ("REPAIRED EXECUTABLE PATH: " + $exe)
    } else {
        Write-Output "ERROR: PowerShell executable was not found. No changes made."
        return
    }
}
$expectedArgs = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $scriptPath + '"'
$correct = ($action.Execute -ieq $exe -and $action.Arguments -eq $expectedArgs)
if (-not $correct) {
    $newAction = New-ScheduledTaskAction -Execute $exe -Argument $expectedArgs
    Set-ScheduledTask -TaskName $taskName -Action $newAction | Out-Null
    Write-Output "REPAIRED: Scheduled task action now points to the existing agent script."
} else {
    Write-Output "TASK ACTION: Already points to the existing agent script."
}
Stop-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
Start-ScheduledTask -TaskName $taskName
Start-Sleep -Seconds 4
$check = Get-ScheduledTask -TaskName $taskName
$info = Get-ScheduledTaskInfo -TaskName $taskName
Write-Output "=== RESULT ==="
$check | Select-Object TaskName,State | Format-List
$info | Select-Object LastRunTime,LastTaskResult | Format-List
Write-Output "Existing Hershkop-Shabbat-* wake schedule was left untouched."
`;
  root.hidden=true;
  try{
   state=await api("/api/admin/screen-config");
   if(!state.key){const bytes=new Uint8Array(32);crypto.getRandomValues(bytes);state.key=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");state.enabled=false;await save(false)}
   render();renderMedia();loadNextAutoRemoval();agentRefresh();
  }catch(e){message(root,"טעינת הגדרות המסך נכשלה: "+e.message,true)}
 }
 async function save(showMessage=true){
  try{await api("/api/admin/screen-config",{method:"PUT",body:JSON.stringify({key:state.key,enabled:state.enabled===true})});if(showMessage)message(root,"הגדרות המסך נשמרו.");render()}
  catch(e){if(showMessage)message(root,"שמירת הגדרות המסך נכשלה: "+e.message,true);throw e}
 }
 $("screenEnabled").addEventListener("change",async e=>{if(!state)return;state.enabled=e.target.checked;try{await save()}catch{e.target.checked=!state.enabled;state.enabled=!state.enabled}});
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

 async function agentRefresh(){
  try{
   const data=await api("/api/admin/screen-agent");
   const wake=data.state?.wakeStatus;const wakeEl=$("screenWakeStatus");if(wake?.checkedAt){const checked=new Date(wake.checkedAt).toLocaleString("he-IL");const good=Number(wake.wakeToRun)>0&&Number(wake.futureCount)>0;wakeEl.textContent=good?"תזמון התעוררות פעיל: "+wake.wakeToRun+" משימות WakeToRun, "+wake.futureCount+" מועדים עתידיים. בדיקה: "+checked:"תזמון התעוררות לא תקין: נמצאו "+(wake.wakeToRun||0)+" משימות WakeToRun ו-"+(wake.futureCount||0)+" מועדים עתידיים. בדיקה: "+checked;wakeEl.className="notice"+(good?"":" error");}else{wakeEl.textContent="טרם התקבל מהמחשב דיווח על משימות ההתעוררות. יש להתקין את גרסת הסוכן המעודכנת.";wakeEl.className="notice error";}const lastSeen=Number(data.state?.lastSeen)||0;const age=lastSeen?Date.now()-lastSeen:Infinity;const connected=age>=0&&age<150000;$("screenAgentStatus").textContent=connected?"סוכן מחובר עכשיו. דיווח אחרון: "+new Date(lastSeen).toLocaleString("he-IL"):lastSeen?"הסוכן אינו מחובר כרגע. דיווח אחרון: "+new Date(lastSeen).toLocaleString("he-IL"):"הסוכן עדיין לא התחבר. הרץ את קובץ ההתקנה המעודכן במחשב.";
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

 $("screenKioskStart").addEventListener("click",()=>queueAgent("$profile = Join-Path $env:LOCALAPPDATA \"HershkopShabbatKiosk\"\n$procs = @(Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($profile) -and $_.CommandLine -match '--kiosk' })\nif ($procs.Count -eq 0) {\n  $lnk = Join-Path ([Environment]::GetFolderPath(\"Startup\")) \"Hershkop Shabbat Screen.lnk\"\n  if (-not (Test-Path $lnk)) { throw \"Startup shortcut not found\" }\n  Start-Process $lnk\n  Start-Sleep -Seconds 3\n  $procs = @(Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($profile) -and $_.CommandLine -match '--kiosk' })\n}\nAdd-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class KioskFocus { [DllImport(\"user32.dll\")] public static extern bool SetForegroundWindow(IntPtr hWnd); [DllImport(\"user32.dll\")] public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow); }' -ErrorAction SilentlyContinue\n$ws = New-Object -ComObject WScript.Shell\n$focused = $false\nfor ($try = 0; $try -lt 12 -and -not $focused; $try++) {\n  foreach ($p in $procs) {\n    $gp = Get-Process -Id $p.ProcessId -ErrorAction SilentlyContinue\n    if ($gp -and $gp.MainWindowHandle -ne 0) {\n      [KioskFocus]::ShowWindowAsync($gp.MainWindowHandle, 9) | Out-Null\n      $focused = $ws.AppActivate([int]$gp.Id)\n      if (-not $focused) { $focused = [KioskFocus]::SetForegroundWindow($gp.MainWindowHandle) }\n      if ($focused) { break }\n    }\n  }\n  if (-not $focused) { Start-Sleep -Milliseconds 700 }\n}\nif ($focused) { \"חלון הקיוסק הועבר לחזית.\" } else { \"Chrome kiosk is running, but Windows did not allow foreground activation. Try clicking the screen once.\" }"));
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
 $("screenAgentRestart").addEventListener("click",()=>queueAgent('$task = "Hershkop Shabbat Screen Agent"\n$scheduled = Get-ScheduledTask -TaskName $task -ErrorAction Stop\nStop-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue\n$oldTasks = @(Get-ScheduledTask -ErrorAction SilentlyContinue | Where-Object { $_.TaskName -like "Hershkop-Shabbat-*" })\n$removed = 0\nforeach ($oldTask in $oldTasks) { Unregister-ScheduledTask -TaskName $oldTask.TaskName -TaskPath $oldTask.TaskPath -Confirm:$false -ErrorAction SilentlyContinue; $removed++ }\nGet-CimInstance Win32_Process | Where-Object { $_.CommandLine -like "*screen-agent.ps1*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }\nStart-ScheduledTask -TaskName $task\nStart-Sleep -Seconds 15\n"נמחקו $removed משימות תזמון ישנות מסוג Hershkop-Shabbat-*. משימת הסוכן נשמרה."\nGet-ScheduledTask -TaskName $task | Select-Object TaskName,State | Format-List\nGet-ScheduledTaskInfo -TaskName $task | Select-Object LastRunTime,LastTaskResult | Format-List'));
 $("screenKioskStop").addEventListener("click",()=>queueAgent("__KIOSK_STOP__"));
 $("screenAgentRefresh").addEventListener("click",agentRefresh);
 setInterval(()=>{if(!document.hidden)agentRefresh()},20000);
 $("screenMediaDelete").addEventListener("click",()=>remove("media"));
 $("screenDefaultDelete").addEventListener("click",()=>remove("default"));
 return {load};
}
window.HershkopAdminScreen={create};
})();