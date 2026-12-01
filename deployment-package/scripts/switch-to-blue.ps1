# ==============================================================================
# CloudVault: Switch Production Traffic to BLUE (V1.0.0 Stable) - PowerShell
# ==============================================================================
$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Split-Path -Parent $scriptDir
$nginxConf = Join-Path $rootDir "nginx\active-upstream.conf"
$backupConf = Join-Path $rootDir "nginx\active-upstream.conf.bak"

Write-Host "==================================================" -ForegroundColor Cyan
Write-Host " [TRAFFIC SWITCH] Target: BLUE (Port 8001)" -ForegroundColor Cyan
Write-Host "=================================================="

# 1. Health check Blue before switching
Write-Host "[1/5] Verifying Blue health on port 8001..."
try {
    $blueHealth = Invoke-RestMethod -Uri "http://127.0.0.1:8001/health" -TimeoutSec 5
    if ($blueHealth.status -eq "healthy") {
        Write-Host "  --> Blue instance is HEALTHY." -ForegroundColor Green
    } else {
        throw "Blue health status: $($blueHealth.status)"
    }
} catch {
    Write-Host "  [ERROR] Blue is UNHEALTHY or unreachable! Aborting traffic switch." -ForegroundColor Red
    Write-Host "  $_"
    exit 1
}

# 2. Backup current configuration
$oldContent = [System.IO.File]::ReadAllText($nginxConf)
[System.IO.File]::WriteAllText($backupConf, $oldContent, [System.Text.UTF8Encoding]::new($false))

# 3. Update active upstream to Blue (UTF-8 without BOM)
Write-Host "[2/5] Updating active-upstream configuration to cloudvault-blue:8001..."
$newContent = "upstream active_backend {`n    server cloudvault-blue:8001;`n}`n"
[System.IO.File]::WriteAllText($nginxConf, $newContent, [System.Text.UTF8Encoding]::new($false))

# 4. Validate Nginx configuration
Write-Host "[3/5] Validating Nginx configuration..."
& docker exec cloudvault-nginx nginx -t
if ($LASTEXITCODE -ne 0) {
    Write-Host "  [ERROR] Nginx configuration test failed! Restoring backup..." -ForegroundColor Red
    [System.IO.File]::WriteAllText($nginxConf, $oldContent, [System.Text.UTF8Encoding]::new($false))
    docker exec cloudvault-nginx nginx -s reload | Out-Null
    exit 1
}

# 5. Reload Nginx safely
Write-Host "[4/5] Reloading Nginx safely..."
& docker exec cloudvault-nginx nginx -s reload
if ($LASTEXITCODE -ne 0) {
    Write-Host "  [ERROR] Nginx reload failed! Restoring backup..." -ForegroundColor Red
    [System.IO.File]::WriteAllText($nginxConf, $oldContent, [System.Text.UTF8Encoding]::new($false))
    docker exec cloudvault-nginx nginx -s reload | Out-Null
    exit 1
}

# 6. Verify production traffic through Nginx (Port 80)
Write-Host "[5/5] Verifying production traffic on port 80..."
Start-Sleep -Seconds 1
try {
    $liveVer = Invoke-RestMethod -Uri "http://127.0.0.1/api/version" -TimeoutSec 5
    if ($liveVer.release -eq "BLUE") {
        Write-Host "==================================================" -ForegroundColor Green
        Write-Host " SUCCESS: Production traffic routed to BLUE (1.0.0)" -ForegroundColor Green
        Write-Host " Live Release: $($liveVer.release) v$($liveVer.version)" -ForegroundColor Green
        Write-Host "=================================================="
        Remove-Item $backupConf -Force -ErrorAction SilentlyContinue
        exit 0
    } else {
        throw "Expected BLUE but got $($liveVer.release)"
    }
} catch {
    Write-Host "  [ERROR] Verification failed! Live traffic did not reach Blue." -ForegroundColor Red
    Write-Host "  Rolling back to previous configuration..." -ForegroundColor Yellow
    [System.IO.File]::WriteAllText($nginxConf, $oldContent, [System.Text.UTF8Encoding]::new($false))
    docker exec cloudvault-nginx nginx -s reload | Out-Null
    Remove-Item $backupConf -Force -ErrorAction SilentlyContinue
    exit 1
}
