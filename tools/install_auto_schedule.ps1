param(
  [string]$Time = "06:30"
)

$ErrorActionPreference = "Stop"
$TaskName = "SoTayPhapLuat_AutoRadarSync"
$ScriptPath = Join-Path $PSScriptRoot "auto_sync_and_deploy.ps1"

$Action = New-ScheduledTaskAction `
  -Execute "powershell.exe" `
  -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$ScriptPath`""

$Trigger = New-ScheduledTaskTrigger -Daily -At $Time

$Settings = New-ScheduledTaskSettingsSet `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -StartWhenAvailable `
  -RunOnlyIfNetworkAvailable `
  -ExecutionTimeLimit (New-TimeSpan -Minutes 15)

Register-ScheduledTask `
  -TaskName $TaskName `
  -Action $Action `
  -Trigger $Trigger `
  -Settings $Settings `
  -Description "Tu dong cao van ban Dat dai & Thuy loi tu vanban.chinhphu.vn va deploy len Vercel hang ngay." `
  -Force | Out-Null

$t = Get-ScheduledTask -TaskName $TaskName
$info = Get-ScheduledTaskInfo -TaskName $TaskName
Write-Output "Task: $($t.TaskName) | State: $($t.State) | NextRunTime: $($info.NextRunTime)"

