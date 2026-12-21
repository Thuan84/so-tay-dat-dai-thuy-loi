$ErrorActionPreference = "Continue"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$gh = if (Get-Command gh -ErrorAction SilentlyContinue) { "gh" } else { "C:\Program Files\GitHub CLI\gh.exe" }
if ($gh -ne "gh" -and -not (Test-Path $gh)) {
  Write-Error "Khong tim thay GitHub CLI (gh). Hay cai lai bang: winget install GitHub.cli"
  exit 1
}

# 1. Kiem tra dang nhap GitHub (PowerShell 5.1 can Continue khi native cmd ghi stderr)
& $gh auth status 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) {
  Write-Host ">>> Dang mo trinh duyet dang nhap GitHub (copy ma 8 ky tu va bam Enter)..." -ForegroundColor Cyan
  & $gh auth login --hostname github.com --git-protocol https --web
  if ($LASTEXITCODE -ne 0) {
    Write-Error "Dang nhap GitHub chua thanh cong."
    exit 1
  }
}

# 2. Dam bao commit moi nhat truoc khi day len GitHub
& git add -A 2>&1 | Out-Null
& git diff --cached --quiet 2>$null
if ($LASTEXITCODE -ne 0) {
  & git commit -m "chore: sync du lieu moi nhat truoc khi push GitHub" 2>&1 | Out-Null
}

# 3. Tao repo tren GitHub & push nhanh main
$hasOrigin = & git remote 2>$null | Where-Object { $_ -eq "origin" }
if (-not $hasOrigin) {
  & $gh repo create so-tay-dat-dai-thuy-loi --public --source=. --remote=origin --push
  if ($LASTEXITCODE -ne 0) {
    Write-Host "Repo co the da ton tai - thu gan remote va push..." -ForegroundColor Yellow
    $ghUser = (& $gh api user --jq ".login" 2>$null).Trim()
    if ($ghUser) {
      & git remote add origin "https://github.com/$ghUser/so-tay-dat-dai-thuy-loi.git" 2>$null
      & git push -u origin main
    }
  }
} else {
  & git push -u origin main
}

# 4. Kich hoat thu workflow Auto Radar Sync tren GitHub Actions
& $gh workflow run "auto-radar-sync.yml" 2>&1 | Out-Null

Write-Host ""
Write-Host ">>> HOAN TAT DAY LEN GITHUB + BAT GITHUB ACTIONS!" -ForegroundColor Green
Write-Host "Buoc cuoi (10 giay): Mo Vercel Dashboard -> Settings -> Git -> Connect repo 'so-tay-dat-dai-thuy-loi'." -ForegroundColor Yellow
Start-Process "https://vercel.com/nguyenngocthuans-projects/so-tay-dat-dai-thuy-loi/settings/git"
