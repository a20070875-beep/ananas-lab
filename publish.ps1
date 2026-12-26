param(
  [string]$Message = "chore: update ananas-lab V8"
)

$ErrorActionPreference = "Stop"
Set-Location -Path "D:\ananas-lab"

Write-Host "=== 1) Running tools/validate.py ===" -ForegroundColor Cyan
if (Get-Command py -ErrorAction SilentlyContinue) {
  py tools/validate.py
} elseif (Get-Command python -ErrorAction SilentlyContinue) {
  python tools/validate.py
} else {
  Write-Error "Python not found on PATH."
  exit 1
}
if ($LASTEXITCODE -ne 0) {
  Write-Error "Validation failed! Publishing aborted."
  exit 1
}

Write-Host "=== 2) Security scan before staging ===" -ForegroundColor Cyan
git add -A

$stagedFiles = git diff --cached --name-only
$forbiddenPaths = @()
foreach ($f in $stagedFiles) {
  if ($f -eq ".env" -or $f -like ".env.*" -and $f -ne ".env.example") {
    $forbiddenPaths += $f
  }
  if ($f -like "source/*") {
    $forbiddenPaths += $f
  }
}

if ($forbiddenPaths.Count -gt 0) {
  git reset | Out-Null
  Write-Error ("SECURITY STOP: Forbidden files detected in git stage: " + ($forbiddenPaths -join ", "))
  exit 1
}

$secretPatterns = @(
  "AIzaSy[0-9A-Za-z\-_]{20,}",
  "GEMINI_API_KEY\s*=\s*(?!your_gemini_api_key_here)[^\s#]{10,}",
  "https://script\.google\.com/macros/s/[A-Za-z0-9\-_]+/exec"
)

$leaks = @()
foreach ($f in $stagedFiles) {
  if (-not (Test-Path $f)) { continue }
  $ext = [System.IO.Path]::GetExtension($f).ToLower()
  if ($ext -in @(".mp3", ".wav", ".png", ".jpg", ".jpeg", ".webp", ".ico", ".gif")) { continue }
  $content = Get-Content -Path $f -Raw -ErrorAction SilentlyContinue
  if (-not $content) { continue }
  foreach ($pat in $secretPatterns) {
    if ($content -match $pat) {
      $leaks += "$f (matched secret pattern)"
    }
  }
}

if ($leaks.Count -gt 0) {
  git reset | Out-Null
  Write-Error ("SECURITY STOP: Possible API key or Apps Script URL detected in: " + ($leaks -join ", "))
  exit 1
}

Write-Host "=== 3) Commit and Push ===" -ForegroundColor Green
$status = git status --porcelain
if (-not $status) {
  Write-Host "Nothing new to commit." -ForegroundColor Yellow
  exit 0
}

git commit -m $Message
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

git push
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "Published successfully to GitHub!" -ForegroundColor Green
