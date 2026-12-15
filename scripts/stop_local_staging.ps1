$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $RepoRoot

Write-Host "Stopping NKB Local Staging containers..." -ForegroundColor Yellow
docker compose --env-file .env.staging -f docker-compose.staging.yml down
Write-Host "Local Staging stopped (database volume 'nkb_mfg_staging_postgres_data' preserved)." -ForegroundColor Green
