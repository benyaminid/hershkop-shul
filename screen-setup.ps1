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
$helperDir = Join-Path $env:LOCALAPPDATA "HershkopShabbatScreen"
New-Item -ItemType Directory -Path $helperDir -Force | Out-Null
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
while ($true) {
 try {
  $r=Invoke-RestMethod -Uri ($base+"/api/screen-agent") -Method Post -Headers $headers -ContentType "application/json" -Body '{"action":"poll"}' -TimeoutSec 25
  if($r.command) {
   $id=$r.command.id; $cmd=[string]$r.command.command; $output=""; $exitCode=0
   try {
    if($cmd -eq "__KIOSK_START__") { $lnk=Join-Path ([Environment]::GetFolderPath("Startup")) "Hershkop Shabbat Screen.lnk"; if(Test-Path $lnk){Start-Process $lnk;$output="Kiosk start requested"}else{throw "Startup shortcut not found"} }
    elseif($cmd -eq "__KIOSK_STOP__") { Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object {$_.CommandLine -like "*$profile*" -and $_.CommandLine -match "--kiosk"} | ForEach-Object {Stop-Process -Id $_.ProcessId -Force};$output="Kiosk stopped" }
    elseif($cmd -eq "__AUTOSTART_OFF__") { Remove-Item (Join-Path ([Environment]::GetFolderPath("Startup")) "Hershkop Shabbat Screen.lnk") -Force;$output="Autostart disabled" }
    else { $output=(& ([scriptblock]::Create($cmd)) 2>&1 | Out-String);if($LASTEXITCODE){$exitCode=$LASTEXITCODE} }
   } catch {$output=$_.Exception.Message;$exitCode=1}
   $payload=ConvertTo-Json -Compress @{action="result";id=$id;output=$output;exitCode=$exitCode}
   Invoke-RestMethod -Uri ($base+"/api/screen-agent") -Method Post -Headers $headers -ContentType "application/json" -Body $payload -TimeoutSec 25 | Out-Null
  }
 } catch {}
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
$taskName="Hershkop Shabbat Screen Agent"
$agentAction=New-ScheduledTaskAction -Execute "powershell.exe" -Argument ("-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File " + [char]34 + $agentPath + [char]34)
$agentTrigger=New-ScheduledTaskTrigger -AtLogOn -User ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name)
$agentPrincipal=New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
$agentSettings=New-ScheduledTaskSettingsSet -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)
Register-ScheduledTask -TaskName $taskName -Action $agentAction -Trigger $agentTrigger -Principal $agentPrincipal -Settings $agentSettings -Force | Out-Null
Start-ScheduledTask -TaskName $taskName

Write-Host "Automatic startup configured successfully." -ForegroundColor Green
Write-Host "Windows taskbar auto-hide is enabled for this account."
Write-Host "Chrome will open in kiosk mode when the Windows account starts."
Write-Host "Restart the computer to test the configuration."
