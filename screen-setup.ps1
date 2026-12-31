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

$startup = [Environment]::GetFolderPath("Startup")
$shortcutPath = Join-Path $startup "Hershkop Shabbat Screen.lnk"
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $chrome
$shortcut.Arguments = '--kiosk --no-first-run --disable-session-crashed-bubble "' + $ScreenUrl + '"'
$shortcut.WorkingDirectory = Split-Path $chrome
$shortcut.Save()

powercfg /change standby-timeout-ac 0 | Out-Null
powercfg /change monitor-timeout-ac 0 | Out-Null
Write-Host "Automatic startup configured successfully." -ForegroundColor Green
Write-Host "Chrome will open in kiosk mode when the Windows account starts."
Write-Host "Restart the computer to test the configuration."
