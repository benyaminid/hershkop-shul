param(
  [Parameter(Mandatory=$true)]
  [ValidatePattern('^https://[^\s]+/screen\.html\?key=[A-Za-z0-9_-]{32,128}$')]
  [string]$ScreenUrl
)
$ErrorActionPreference = "Stop"
$chromeCandidates = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "$env:ProgramFiles(x86)\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
)
$chrome = $chromeCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $chrome) { throw "Google Chrome לא נמצא. התקן את Chrome ונסה שוב." }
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
Write-Host "ההפעלה האוטומטית הוגדרה בהצלחה." -ForegroundColor Green
Write-Host "Chrome ייפתח במסך מלא עם הפעלת חשבון Windows."
Write-Host "הפעל מחדש את המחשב כדי לבדוק."
