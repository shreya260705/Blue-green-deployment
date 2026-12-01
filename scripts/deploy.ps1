# ==============================================================================
# CloudVault: Automated Blue-Green Deployment Script - PowerShell
# Usage: .\scripts\deploy.ps1 [BLUE|GREEN]
# ==============================================================================
param(
    [Parameter(Mandatory=$true)]
    [ValidateSet("BLUE", "GREEN")]
    [string]$Target
)

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Split-Path -Parent $scriptDir
$composeFile = Join-Path $rootDir "docker\docker-compose.yml"

if ($Target -eq "BLUE") {
    $port = 8001
    $container = "cloudvault-blue"
    $switchScript = Join-Path $scriptDir "switch-to-blue.ps1"
} else {
    $port = 8002
    $container = "cloudvault-green"
    $switchScript = Join-Path $scriptDir "switch-to-green.ps1"
}

Write-Host "==================================================" -ForegroundColor Cyan
Write-Host " DEPLOYMENT WORKFLOW: Target $Target" -ForegroundColor Cyan
Write-Host "=================================================="

# 1. Ensure target container is running / built
Write-Host "[Step 1/4] Ensuring container $container is running..."
docker compose -f $composeFile up -d $container

# 2. Wait for health endpoint to report healthy
Write-Host "[Step 2/4] Waiting for $container on port $port to become healthy..."
$maxRetries = 15
$count = 0
$healthy = $false

while ($count -lt $maxRetries) {
    try {
        $res = Invoke-RestMethod -Uri "http://127.0.0.1:$port/health" -TimeoutSec 2 -ErrorAction Stop
        if ($res.status -eq "healthy") {
            $healthy = $true
            break
        }
    } catch {}
    Write-Host "  Waiting for $container ($count/$maxRetries)..."
    Start-Sleep -Seconds 2
    $count++
}

if (-not $healthy) {
    Write-Host "  [ERROR] $container failed health checks on port $port within timeout!" -ForegroundColor Red
    Write-Host "  Deployment aborted. Live traffic remains unchanged." -ForegroundColor Yellow
    exit 1
}
Write-Host "  --> $container is HEALTHY." -ForegroundColor Green

# 3. Switch live traffic to target
Write-Host "[Step 3/4] Promoting $Target to receive live production traffic..."
& $switchScript
if ($LASTEXITCODE -ne 0) {
    Write-Host "  [ERROR] Traffic promotion failed!" -ForegroundColor Red
    exit 1
}

# 4. Final verification through Nginx
Write-Host "[Step 4/4] Final verification through Nginx proxy..."
try {
    $finalVer = Invoke-RestMethod -Uri "http://127.0.0.1/api/version" -TimeoutSec 5
    if ($finalVer.release -eq $Target) {
        Write-Host "==================================================" -ForegroundColor Green
        Write-Host " DEPLOYMENT SUCCESSFUL: $Target is now LIVE on Port 80" -ForegroundColor Green
        Write-Host "=================================================="
        exit 0
    } else {
        throw "Expected $Target but got $($finalVer.release)"
    }
} catch {
    Write-Host "  [ERROR] Final verification failed! Triggering automatic rollback..." -ForegroundColor Red
    $rollbackScript = Join-Path $scriptDir "rollback.ps1"
    & $rollbackScript
    exit 1
}
