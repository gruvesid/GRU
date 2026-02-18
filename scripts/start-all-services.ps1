# Start all services for local development (Windows PowerShell)
# Run from repo root: .\scripts\start-all-services.ps1

$ErrorActionPreference = "Continue"
$repoRoot = Split-Path -Parent (Split-Path -Parent $PSCommandPath)

Write-Host "=== SF2D365 Local Dev - Starting services ===" -ForegroundColor Cyan
Write-Host ""

# 1. Optional: Start Qdrant (and Postgres/Redis) via Docker
if (Get-Command docker -ErrorAction SilentlyContinue) {
    Write-Host "[1/4] Starting Docker (Qdrant, Postgres, Redis)..." -ForegroundColor Yellow
    Set-Location $repoRoot
    docker compose -f docker/docker-compose.dev.yml up -d 2>$null
    if ($LASTEXITCODE -eq 0) {
        Write-Host "      Docker containers started. Qdrant: http://localhost:6333/dashboard" -ForegroundColor Green
    } else {
        Write-Host "      Docker not running or failed. Start Docker Desktop and run: docker compose -f docker/docker-compose.dev.yml up -d" -ForegroundColor DarkYellow
    }
} else {
    Write-Host "[1/4] Docker not in PATH. Start Qdrant manually if needed (see README)." -ForegroundColor DarkYellow
}

# 2. Start AI service in background (port 8001 on Windows)
Write-Host ""
Write-Host "[2/4] Starting AI service (port 8001) in background..." -ForegroundColor Yellow
$env:PORT = "8001"
$aiStart = Start-Process -FilePath "node" -ArgumentList "scripts/start-ai-service.js" -WorkingDirectory $repoRoot -PassThru -WindowStyle Hidden
$aiStart.Id | Out-File -FilePath (Join-Path $repoRoot ".dev-ai-pid") -Force
Write-Host "      AI service PID: $($aiStart.Id). Stop with: pnpm stop:all" -ForegroundColor Green

# 3. Wait a moment then start API + Web in this terminal
Write-Host ""
Write-Host "[3/4] Waiting 3s for AI to bind..." -ForegroundColor Yellow
Start-Sleep -Seconds 3

# 4. Health check then run pnpm dev (Web + API) in foreground
Write-Host "[4/4] Starting Web (3001) + API (4001) in this terminal..." -ForegroundColor Yellow
try {
    $r = Invoke-WebRequest -Uri "http://localhost:8001/health" -UseBasicParsing -TimeoutSec 3
    Write-Host "      AI service is up at http://localhost:8001" -ForegroundColor Green
} catch {
    Write-Host "      AI service may still be starting. Proceeding." -ForegroundColor DarkYellow
}
Write-Host ""
Write-Host "=== Web + API (Ctrl+C to stop this terminal; run  pnpm stop:all  to stop AI too) ===" -ForegroundColor Cyan
Write-Host "   Web: http://localhost:3001   API: http://localhost:4001   AI: http://localhost:8001" -ForegroundColor Gray
Write-Host ""
Set-Location $repoRoot
pnpm dev
