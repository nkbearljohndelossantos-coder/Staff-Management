param(
    [switch]$SkipBuild,
    [switch]$SyncFromVps
)

$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $RepoRoot

Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host "  NKB MANUFACTURING -- LOCAL STAGING ENVIRONMENT STARTUP" -ForegroundColor Cyan
Write-Host "  Frontend URL: http://localhost:39201" -ForegroundColor Green
Write-Host "  Backend API:  http://localhost:39202/api/health" -ForegroundColor Green
Write-Host "  PostgreSQL:   127.0.0.1:5433 (nkb_scanner_db)" -ForegroundColor Green
Write-Host "  Vite Dev HMR: http://localhost:3001 (optional: npm run dev)" -ForegroundColor Yellow
Write-Host "=================================================================" -ForegroundColor Cyan

# 1. Ensure Docker daemon is running
$dockerOk = $false
try {
    docker info --format "{{.ServerVersion}}" 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) { $dockerOk = $true }
} catch {}

if (-not $dockerOk) {
    $desktopExe = "C:\Program Files\Docker\Docker\Docker Desktop.exe"
    if (Test-Path $desktopExe) {
        Write-Host "[1/4] Starting Docker Desktop..." -ForegroundColor Yellow
        Start-Process explorer.exe -ArgumentList "`"$desktopExe`""
        $maxWait = 90
        $elapsed = 0
        while ($elapsed -lt $maxWait) {
            Start-Sleep -Seconds 3
            $elapsed += 3
            docker info --format "{{.ServerVersion}}" 2>$null | Out-Null
            if ($LASTEXITCODE -eq 0) {
                $dockerOk = $true
                break
            }
            Write-Host "      Waiting for Docker engine... ($elapsed/$maxWait s)" -ForegroundColor DarkGray
        }
    }
}

if (-not $dockerOk) {
    Write-Host "ERROR: Docker Engine is not running. Please open Docker Desktop and re-run." -ForegroundColor Red
    exit 1
}

# 2. Ensure .env.staging exists
if (-not (Test-Path ".env.staging")) {
    Copy-Item ".env.staging.example" ".env.staging"
    Write-Host "[2/4] Created .env.staging from .env.staging.example" -ForegroundColor Green
}

# 3. Always build latest frontend dist unless -SkipBuild is explicitly set
if (-not $SkipBuild) {
    Write-Host "[2/4] Building latest frontend bundle (dist/)..." -ForegroundColor Yellow
    npm.cmd run build
}

# 4. Start Local Staging Docker stack
Write-Host "[3/4] Starting Local Staging containers (Postgres + Backend + Frontend)..." -ForegroundColor Yellow
docker compose --env-file .env.staging -f docker-compose.staging.yml up -d --build

if ($SyncFromVps) {
    Write-Host "[3.5/4] Syncing read-only snapshot from VPS daily backup into Local Staging..." -ForegroundColor Yellow
    python scripts/sync_vps_to_local_staging.py
}

# 5. Verify Health
Write-Host "[4/4] Verifying Local Staging health..." -ForegroundColor Yellow
Start-Sleep -Seconds 3
docker compose --env-file .env.staging -f docker-compose.staging.yml ps

try {
    $health = Invoke-RestMethod -Uri "http://127.0.0.1:39202/api/health" -TimeoutSec 10
    Write-Host "`n[OK] Staging Backend Health: $($health | ConvertTo-Json -Compress)" -ForegroundColor Green
} catch {
    Write-Host "[WARN] Backend health check pending: $($_.Exception.Message)" -ForegroundColor Yellow
}

Write-Host "`nLocal Staging is READY at: http://localhost:39201" -ForegroundColor Green
