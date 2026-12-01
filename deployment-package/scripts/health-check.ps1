# ==============================================================================
# CloudVault: Health Check Automation Probe - PowerShell
# ==============================================================================

Write-Host "==================================================" -ForegroundColor Cyan
Write-Host " CLOUDVAULT AUTOMATED HEALTH-CHECK PROBE" -ForegroundColor Cyan
Write-Host "=================================================="

# Check Blue
Write-Host -NoNewline "Checking Blue Instance (Port 8001)... "
try {
    $blueRes = Invoke-RestMethod -Uri "http://127.0.0.1:8001/health" -TimeoutSec 3 -ErrorAction Stop
    $blueStatus = "HEALTHY ($($blueRes.version))"
    Write-Host $blueStatus -ForegroundColor Green
} catch {
    $blueStatus = "UNHEALTHY / DOWN"
    Write-Host $blueStatus -ForegroundColor Red
}

# Check Green
Write-Host -NoNewline "Checking Green Instance (Port 8002)... "
try {
    $greenRes = Invoke-RestMethod -Uri "http://127.0.0.1:8002/health" -TimeoutSec 3 -ErrorAction Stop
    $greenStatus = "HEALTHY ($($greenRes.version))"
    Write-Host $greenStatus -ForegroundColor Green
} catch {
    $greenStatus = "UNHEALTHY / DOWN"
    Write-Host $greenStatus -ForegroundColor Red
}

# Check Nginx
Write-Host -NoNewline "Checking Nginx Proxy (Port 80)... "
try {
    $nginxRes = Invoke-RestMethod -Uri "http://127.0.0.1/health" -TimeoutSec 3 -ErrorAction Stop
    $nginxStatus = "HEALTHY"
    Write-Host $nginxStatus -ForegroundColor Green
} catch {
    $nginxStatus = "UNHEALTHY / DOWN"
    Write-Host $nginxStatus -ForegroundColor Red
}

# Check Live Production Application
Write-Host -NoNewline "Checking Live Production Traffic... "
try {
    $liveVer = Invoke-RestMethod -Uri "http://127.0.0.1/api/version" -TimeoutSec 3 -ErrorAction Stop
    $liveRelease = $liveVer.release
    $liveVersion = $liveVer.version
    Write-Host "ACTIVE: $liveRelease (v$liveVersion)" -ForegroundColor Yellow
} catch {
    $liveRelease = "UNKNOWN"
    $liveVersion = "—"
    Write-Host "OFFLINE" -ForegroundColor Red
}

Write-Host "--------------------------------------------------"
Write-Host "SUMMARY:"
Write-Host "  Blue (8001)       : $blueStatus"
Write-Host "  Green (8002)      : $greenStatus"
Write-Host "  Nginx Proxy (80)  : $nginxStatus"
Write-Host "  Live Production   : $liveRelease (v$liveVersion)"
Write-Host "--------------------------------------------------"

if ($nginxStatus -eq "HEALTHY" -and $liveRelease -ne "UNKNOWN") {
    Write-Host "RESULT: Overall Deployment Platform is HEALTHY." -ForegroundColor Green
    exit 0
} else {
    Write-Host "RESULT: Overall Deployment Platform has FAILURES." -ForegroundColor Red
    exit 1
}
