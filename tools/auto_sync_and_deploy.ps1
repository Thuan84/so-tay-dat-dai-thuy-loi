param(
  [switch]$ForceDeploy,
  [int]$Limit = 10
)

$ErrorActionPreference = "Continue"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$LogFile = Join-Path $PSScriptRoot "radar_sync.log"
function Write-Log([string]$Msg) {
  $ts = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
  $line = "[$ts] $Msg"
  Add-Content -Path $LogFile -Value $line -Encoding UTF8
  Write-Output $line
}

$BundlePath = Join-Path $Root "data\handbook_bundle.js"
$BeforeHash = if (Test-Path $BundlePath) { (Get-FileHash $BundlePath -Algorithm SHA256).Hash } else { "" }

Write-Log "=== Bat dau Radar Auto-Sync (limit=$Limit) ==="
$pyOut = & python -X utf8 "tools\auto_update_handbook.py" --sync --limit $Limit 2>&1
$pyCode = $LASTEXITCODE
if ($pyOut) {
  ($pyOut | Out-String).Trim() -split "`r?`n" | Select-Object -Last 6 | ForEach-Object { Write-Log "  py: $_" }
}
if ($pyCode -ne 0) {
  Write-Log "ERROR: auto_update_handbook.py exited with code $pyCode"
  exit $pyCode
}

$AfterHash = if (Test-Path $BundlePath) { (Get-FileHash $BundlePath -Algorithm SHA256).Hash } else { "" }
$Changed = ($BeforeHash -ne $AfterHash)

if (-not $Changed -and -not $ForceDeploy) {
  Write-Log "Khong co van ban moi - bo qua deploy."
  exit 0
}

Write-Log "Phat hien du lieu moi (hoac ForceDeploy) -> bat dau cap nhat..."

# 1. Neu da noi GitHub remote -> commit & push
if (Test-Path (Join-Path $Root ".git")) {
  $hasOrigin = & git remote 2>$null | Where-Object { $_ -eq "origin" }
  if ($hasOrigin) {
    & git add data/handbook_bundle.js 2>&1 | Out-Null
    & git diff --cached --quiet 2>$null
    if ($LASTEXITCODE -ne 0) {
      $d = (Get-Date).ToString("yyyy-MM-dd")
      & git commit -m "chore(radar): auto-sync van ban Dat dai & Thuy loi ($d)" 2>&1 | Out-Null
      $pushOut = & git push origin main 2>&1
      Write-Log "git push exit=$LASTEXITCODE"
    }
  }
}

# 2. Deploy truc tiep len Vercel production (luon hoat dong du chua link Git)
$vcCmd = Get-Command vercel -ErrorAction SilentlyContinue
if ($vcCmd) {
  $vcOut = & vercel --prod --yes 2>&1
  $vcCode = $LASTEXITCODE
  $urlLine = ($vcOut | Out-String) -split "`r?`n" | Where-Object { $_ -match "Aliased:|Production:" } | Select-Object -Last 1
  Write-Log "vercel deploy exit=$vcCode | $urlLine"
} else {
  Write-Log "WARN: khong tim thay vercel CLI trong PATH."
}

# Giu file log gon (toi da 250 dong gan nhat)
if (Test-Path $LogFile) {
  $lines = Get-Content $LogFile -Encoding UTF8
  if ($lines.Count -gt 250) {
    $lines | Select-Object -Last 250 | Set-Content $LogFile -Encoding UTF8
  }
}
Write-Log "=== Hoan tat Radar Auto-Sync ==="

