$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$gh = if (Get-Command gh -ErrorAction SilentlyContinue) { "gh" } else { "C:\Program Files\GitHub CLI\gh.exe" }
if (-not (Test-Path $gh) -and $gh -ne "gh") {
  Write-Error "Khong tim thay GitHub CLI (gh). Hay cai lai bang: winget install GitHub.cli"
  exit 1
}

# 1. Dang nhap GitHub qua trinh duyet neu chua dang nhap
& $gh auth status 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
  Write-Host ">>> Dang mo trinh duyet dang nhap GitHub (chon Login with a web browser)..." -ForegroundColor Cyan
  & $gh auth login --hostname github.com --git-protocol https --web
}

# 2. Tao repo tren GitHub & push nhanh main
$hasOrigin = & git remote 2>$null | Where-Object { $_ -eq "origin" }
if (-not $hasOrigin) {
  & $gh repo create so-tay-dat-dai-thuy-loi --public --source=. --remote=origin --push
} else {
  & git push -u origin main
}

# 3. Kich hoat thu workflow Auto Radar Sync tren GitHub Actions
& $gh workflow run "auto-radar-sync.yml" 2>$null

Write-Host ""
Write-Host ">>> HOAN TAT DAY LEN GITHUB + BAT GITHUB ACTIONS!" -ForegroundColor Green
Write-Host "Buoc cuoi (10 giay): Mo Vercel Dashboard -> Project so-tay-dat-dai-thuy-loi -> Settings -> Git -> Connect GitHub repo 'so-tay-dat-dai-thuy-loi'." -ForegroundColor Yellow
Start-Process "https://vercel.com/nguyenngocthuans-projects/so-tay-dat-dai-thuy-loi/settings/git"
