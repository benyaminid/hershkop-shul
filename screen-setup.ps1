param(
  [Parameter(Mandatory=$true)]
  [ValidatePattern('^https://[^\s]+/screen\.html#key=[A-Za-z0-9_-]{32,128}$')]
  [string]$ScreenUrl,
  [Parameter(Mandatory=$true)]
  [ValidatePattern("^[a-f0-9]{64}$")]
  [string]$AgentKey
)
$ErrorActionPreference = "Stop"

# Keep this script ASCII-only. Windows PowerShell 5 may interpret UTF-8 files
# without a BOM using the local ANSI code page, corrupting non-ASCII strings.
$chromeCandidates = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "$env:ProgramFiles(x86)\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
)
$chrome = $chromeCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $chrome) { throw "Google Chrome was not found. Install Chrome and run this script again." }

# Enable Windows taskbar auto-hide for the current Windows account.
$advancedKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StuckRects3"
if (Test-Path $advancedKey) {
  $settings = (Get-ItemProperty -Path $advancedKey -Name Settings -ErrorAction Stop).Settings
  if ($settings.Length -gt 8) {
    $settings[8] = 3
    Set-ItemProperty -Path $advancedKey -Name Settings -Value $settings
  }
}

$startup = [Environment]::GetFolderPath("Startup")
$shortcutPath = Join-Path $startup "Hershkop Shabbat Screen.lnk"
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $chrome
$profile = Join-Path $env:LOCALAPPDATA "HershkopShabbatKiosk"
New-Item -ItemType Directory -Path $profile -Force | Out-Null
$desktopPath = [Environment]::GetFolderPath("Desktop")
if (-not $desktopPath) { throw "Could not locate the current user Desktop folder." }
$helperDir = Join-Path $desktopPath "HershkopShabbatScreen"
New-Item -ItemType Directory -Path $helperDir -Force | Out-Null
# Keep a copy of the installer itself on the Desktop as well.
$installerCopy = Join-Path $desktopPath "Hershkop-Shabbat-Screen-Setup.ps1"
if ($PSCommandPath) {
  $sourceInstaller = (Resolve-Path $PSCommandPath).Path
  if ($sourceInstaller -ne $installerCopy) {
    Copy-Item -LiteralPath $sourceInstaller -Destination $installerCopy -Force
  }
}

$exitScript = Join-Path $helperDir "screen-exit.ps1"
@'
$ErrorActionPreference = "SilentlyContinue"
$profile = Join-Path $env:LOCALAPPDATA "HershkopShabbatKiosk"
$escaped = [regex]::Escape($profile)
Get-CimInstance Win32_Process -Filter "Name = 'chrome.exe'" |
  Where-Object { $_.CommandLine -match $escaped -and $_.CommandLine -match '--kiosk' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
'@ | Set-Content -Path $exitScript -Encoding ASCII
$protocolKey = "HKCU:\Software\Classes\hershkop-exit"
New-Item -Path "$protocolKey\shell\open\command" -Force | Out-Null
Set-Item -Path $protocolKey -Value "URL:Shabbat Screen Exit"
New-ItemProperty -Path $protocolKey -Name "URL Protocol" -Value "" -PropertyType String -Force | Out-Null
$handler = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$exitScript`""
Set-Item -Path "$protocolKey\shell\open\command" -Value $handler
$shortcut.Arguments = '--kiosk --user-data-dir="' + $profile + '" --no-first-run --disable-session-crashed-bubble "' + $ScreenUrl + '"'
$shortcut.WorkingDirectory = Split-Path $chrome
$shortcut.Save()

powercfg /change standby-timeout-ac 0 | Out-Null
powercfg /change monitor-timeout-ac 0 | Out-Null

# Apply the taskbar setting immediately.
Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2
Start-Process explorer.exe


$agentPath = Join-Path $helperDir "screen-agent.ps1"
$agentBase = ([uri]$ScreenUrl).GetLeftPart([System.UriPartial]::Authority)
$agentCode = @'
$ErrorActionPreference = "SilentlyContinue"
$base = "__BASE__"
$key = "__KEY__"
$profile = Join-Path $env:LOCALAPPDATA "HershkopShabbatKiosk"
$headers = @{ "X-Agent-Key"=$key }
$logPath = Join-Path $PSScriptRoot "screen-agent.log"
$lastWakeCheck=$null
$lastSuccessLog=[datetime]::MinValue
$lastErrorLog=[datetime]::MinValue
function Write-AgentLog([string]$Message) {
 try {
  if (Test-Path $logPath) {
   $logFile=Get-Item $logPath -ErrorAction SilentlyContinue
   if ($logFile -and $logFile.Length -gt 1048576) { Move-Item $logPath ($logPath + ".old") -Force }
  }
  Add-Content -Path $logPath -Value ("{0} {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"),$Message) -Encoding UTF8
 } catch {}
}
Write-AgentLog "Agent process started."
while ($true) {
 try {
  $wakeStatus=$null
  if(-not $lastWakeCheck -or ((Get-Date)-$lastWakeCheck).TotalSeconds -ge 60) {
   $lastWakeCheck=Get-Date
   $wakeTasks=@(Get-ScheduledTask -ErrorAction SilentlyContinue | Where-Object {$_.TaskName -like "Hershkop-Shabbat-*"})
   $wakeCount=@($wakeTasks | Where-Object {$_.Settings.WakeToRun -eq $true}).Count
   $futureCount=0;$nextRun=$null
   foreach($task in $wakeTasks){$info=Get-ScheduledTaskInfo -TaskName $task.TaskName -TaskPath $task.TaskPath -ErrorAction SilentlyContinue;if($info.NextRunTime -and $info.NextRunTime -gt (Get-Date)){$futureCount++;if(-not $nextRun -or $info.NextRunTime -lt $nextRun){$nextRun=$info.NextRunTime}}}
   $wakeStatus=@{checkedAt=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds();taskCount=$wakeTasks.Count;wakeToRun=$wakeCount;futureCount=$futureCount;nextRunTime=if($nextRun){$nextRun.ToString("o")}else{$null}}
  }
  $pollBody=ConvertTo-Json -Compress @{action="poll";wakeStatus=$wakeStatus}
  $r=Invoke-RestMethod -Uri ($base+"/api/screen-agent") -Method Post -Headers $headers -ContentType "application/json" -Body $pollBody -TimeoutSec 25
  if($r.command) {
   $id=$r.command.id; $cmd=[string]$r.command.command; $output=""; $exitCode=0
   try {
    if($cmd -eq "__KIOSK_START__") { $lnk=Join-Path ([Environment]::GetFolderPath("Startup")) "Hershkop Shabbat Screen.lnk"; if(Test-Path $lnk){Start-Process $lnk;Start-Sleep -Seconds 3;$output="Kiosk start requested"}else{throw "Startup shortcut not found"} }
    elseif($cmd -eq "__KIOSK_STOP__") { Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object {$_.CommandLine -like "*$profile*" -and $_.CommandLine -match "--kiosk"} | ForEach-Object {Stop-Process -Id $_.ProcessId -Force};$output="Kiosk stopped" }
    elseif($cmd -eq "__AUTOSTART_OFF__") { Remove-Item (Join-Path ([Environment]::GetFolderPath("Startup")) "Hershkop Shabbat Screen.lnk") -Force;$output="Autostart disabled" }
    else { $output=(& ([scriptblock]::Create($cmd)) 2>&1 | Out-String);if($LASTEXITCODE){$exitCode=$LASTEXITCODE} }
   } catch {$output=$_.Exception.Message;$exitCode=1}
   $payload=ConvertTo-Json -Compress @{action="result";id=$id;output=$output;exitCode=$exitCode}
   Invoke-RestMethod -Uri ($base+"/api/screen-agent") -Method Post -Headers $headers -ContentType "application/json" -Body $payload -TimeoutSec 25 | Out-Null
  }
  if (((Get-Date)-$lastSuccessLog).TotalSeconds -ge 60) { Write-AgentLog "Server poll succeeded."; $lastSuccessLog=Get-Date }
 } catch {
  if (((Get-Date)-$lastErrorLog).TotalSeconds -ge 60) { Write-AgentLog ("Poll/command error: " + $_.Exception.Message); $lastErrorLog=Get-Date }
 }
 Start-Sleep -Seconds 5
}
'@
$agentCode=$agentCode.Replace("__BASE__",$agentBase).Replace("__KEY__",$AgentKey)
Set-Content -Path $agentPath -Value $agentCode -Encoding ASCII
try {
 $acl=Get-Acl $helperDir
 $acl.SetAccessRuleProtection($true,$false)
 $identity=[System.Security.Principal.WindowsIdentity]::GetCurrent().Name
 $rule=New-Object System.Security.AccessControl.FileSystemAccessRule($identity,"FullControl","ContainerInherit,ObjectInherit","None","Allow")
 $acl.SetAccessRule($rule);Set-Acl -Path $helperDir -AclObject $acl
} catch {}
# Task cleanup and registration are performed only after the calendar download succeeds.


# Create a rolling three-year wake schedule for Shabbat and Israeli Yom Tov.
# Windows scheduled tasks with WakeToRun can resume the PC from sleep.
# A fully shut-down PC requires motherboard/BIOS RTC power-on support.
$scheduleStart = (Get-Date).Date
$scheduleEnd = $scheduleStart.AddYears(3)
$startText = $scheduleStart.ToString("yyyy-MM-dd")
$endText = $scheduleEnd.ToString("yyyy-MM-dd")
$calendarUrl = "https://www.hebcal.com/hebcal?v=1&cfg=json&maj=on&min=off&mod=off&nx=off&c=on&i=on&b=20&start=$startText&end=$endText&latitude=31.7295&longitude=34.7468&tzid=Asia%2FJerusalem&lg=he"
try {
  $calendar = Invoke-RestMethod -Uri $calendarUrl -Method Get -TimeoutSec 90
} catch {
  throw ("Could not download the three-year Jewish calendar. No wake tasks were changed. " + $_.Exception.Message)
}
if (-not $calendar.items) { throw "The calendar returned no events. No wake tasks were changed." }

# Remove all prior tasks created by this installer, then recreate the agent task.
$removedWakeTasks = 0
$oldWakeTasks = @(Get-ScheduledTask -ErrorAction SilentlyContinue | Where-Object { $_.TaskName -like "Hershkop-Shabbat-*" })
foreach ($oldTask in $oldWakeTasks) {
  try {
    Unregister-ScheduledTask -TaskName $oldTask.TaskName -TaskPath $oldTask.TaskPath -Confirm:$false -ErrorAction Stop
    $removedWakeTasks++
  } catch { Write-Warning ("Could not remove old task " + $oldTask.TaskName + ": " + $_.Exception.Message) }
}
$taskName="Hershkop Shabbat Screen Agent"
$oldAgentTask = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
if ($oldAgentTask) { Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction Stop }
$agentAction=New-ScheduledTaskAction -Execute "powershell.exe" -Argument ("-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File " + [char]34 + $agentPath + [char]34)
$agentTrigger=New-ScheduledTaskTrigger -AtLogOn -User ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name)
$agentPrincipal=New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
$agentSettings=New-ScheduledTaskSettingsSet -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $taskName -Action $agentAction -Trigger $agentTrigger -Principal $agentPrincipal -Settings $agentSettings -Force | Out-Null
Start-ScheduledTask -TaskName $taskName

$wakeScript = Join-Path $helperDir "screen-scheduled-start.ps1"
@'
$ErrorActionPreference = "Stop"
$profile = Join-Path $env:LOCALAPPDATA "HershkopShabbatKiosk"
$running = Get-CimInstance Win32_Process -Filter "Name = 'chrome.exe'" |
  Where-Object { $_.CommandLine -and $_.CommandLine.Contains($profile) -and $_.CommandLine -match '--kiosk' }
if (-not $running) {
  $lnk = Join-Path ([Environment]::GetFolderPath("Startup")) "Hershkop Shabbat Screen.lnk"
  if (Test-Path $lnk) { Start-Process $lnk }
}
'@ | Set-Content -Path $wakeScript -Encoding ASCII

# Permit wake timers on AC and battery where Windows policy allows it.
$powerCfg = Join-Path $env:SystemRoot "System32\powercfg.exe"
$subSleep = "238C9FA8-0AAD-41ED-83F4-97BE242C8F20"
$wakeTimers = "BD3B718A-0680-4D9D-8AB2-E1D2B4AC806D"
try {
  & $powerCfg /SETACVALUEINDEX SCHEME_CURRENT $subSleep $wakeTimers 1 | Out-Null
  & $powerCfg /SETDCVALUEINDEX SCHEME_CURRENT $subSleep $wakeTimers 1 | Out-Null
  & $powerCfg /SETACTIVE SCHEME_CURRENT | Out-Null
} catch {
  Write-Warning "Could not enable Windows wake timers automatically. Check power settings."
}

# Previous generated tasks were removed above.

$wakeAction = New-ScheduledTaskAction -Execute "powershell.exe" -Argument ("-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File " + [char]34 + $wakeScript + [char]34)
$wakeSettings = New-ScheduledTaskSettingsSet -WakeToRun -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 5)
$currentUser = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$wakePrincipal = New-ScheduledTaskPrincipal -UserId $currentUser -LogonType Interactive -RunLevel Limited
$createdCount = 0
$scheduledKeys = @{}

function Register-ShabbatWake([datetime]$WakeAt, [string]$Kind) {
  if ($WakeAt -le (Get-Date).AddMinutes(2)) { return }
  $key = $WakeAt.ToString("yyyyMMdd-HHmm")
  if ($script:scheduledKeys.ContainsKey($key)) { return }
  $script:scheduledKeys[$key] = $true
  $taskName = "Hershkop-Shabbat-" + $key + "-" + $Kind
  $trigger = New-ScheduledTaskTrigger -Once -At $WakeAt
  Register-ScheduledTask -TaskName $taskName -Action $wakeAction -Trigger $trigger -Settings $wakeSettings -Principal $wakePrincipal -Force | Out-Null
  $script:createdCount++
}

# Two hours before every candle-lighting time (Friday and Erev Yom Tov).
$tz = [TimeZoneInfo]::FindSystemTimeZoneById("Israel Standard Time")
foreach ($event in @($calendar.items | Where-Object { $_.category -eq "candles" -and $_.date })) {
  $candleInstant = [DateTimeOffset]::Parse([string]$event.date)
  $candleLocal = [TimeZoneInfo]::ConvertTime($candleInstant, $tz).DateTime
  Register-ShabbatWake -WakeAt $candleLocal.AddHours(-2) -Kind "before"
}

# Every Saturday at 07:00 and every major Israeli holiday date at 07:00.
$firstSaturday = $scheduleStart
while ($firstSaturday.DayOfWeek -ne [DayOfWeek]::Saturday) { $firstSaturday = $firstSaturday.AddDays(1) }
for ($day = $firstSaturday; $day -lt $scheduleEnd; $day = $day.AddDays(7)) {
  Register-ShabbatWake -WakeAt $day.AddHours(7) -Kind "morning"
}
$holidayDateKeys = @($calendar.items | Where-Object {
  $_.category -eq "holiday" -and $_.date -and $_.subcat -eq "major"
} | ForEach-Object {
  ([string]$_.date).Substring(0,10)
} | Sort-Object -Unique)
foreach ($dateKey in $holidayDateKeys) {
  $holidayDay = [datetime]::ParseExact($dateKey, "yyyy-MM-dd", [Globalization.CultureInfo]::InvariantCulture)
  if ($holidayDay -ge $scheduleStart -and $holidayDay -lt $scheduleEnd) {
    Register-ShabbatWake -WakeAt $holidayDay.AddHours(7) -Kind "holiday"
  }
}

Write-Host ("Removed " + $removedWakeTasks + " previous Hershkop-Shabbat-* wake tasks.")
Write-Host ("Created " + $createdCount + " new wake tasks through " + $endText + ".")
Write-Host ("Agent and log location: " + $helperDir)
Write-Host "Wake timers are configured for sleep. Power-on from full shutdown depends on BIOS/UEFI RTC support."

Write-Host "Automatic startup configured successfully." -ForegroundColor Green
Write-Host "Windows taskbar auto-hide is enabled for this account."
Write-Host "Chrome will open in kiosk mode when the Windows account starts."
Write-Host "Restart the computer to test the configuration."
