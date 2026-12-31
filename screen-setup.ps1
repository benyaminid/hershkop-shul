param(
  [Parameter(Mandatory=$true)]
  [ValidatePattern('^https://[^\s]+/screen\.html#key=[A-Za-z0-9_-]{32,128}$')]
  [string]$ScreenUrl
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

Write-Host "Automatic startup configured successfully." -ForegroundColor Green
Write-Host "Windows taskbar auto-hide is enabled for this account."
Write-Host "Chrome will open in kiosk mode when the Windows account starts."
Write-Host "Restart the computer to test the configuration."
