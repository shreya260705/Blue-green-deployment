# ==============================================================================
# CloudVault: Automated Rollback Script - PowerShell
# Usage: .\scripts\rollback.ps1 [TARGET_OPTIONAL]
# ==============================================================================
param(
    [ValidateSet("BLUE", "GREEN")]
    [string]$Target
)

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "==================================================" -ForegroundColor Yellow
Write-Host " CLOUDVAULT AUTOMATED ROLLBACK" -ForegroundColor Yellow
Write-Host "=================================================="

# Determine currently active version if Target not explicitly passed
if (-not $Target) {
    try {
        $live = Invoke-RestMethod -Uri "http://127.0.0.1/api/version" -TimeoutSec 3 -ErrorAction Stop
        if ($live.release -eq "GREEN") {
            $Target = "BLUE"
        } else {
            $Target = "GREEN"
        }
    } catch {
        $Target = "BLUE"
    }
}

Write-Host "Rolling Back Production Traffic to: $Target" -ForegroundColor Cyan

if ($Target -eq "BLUE") {
    $switchScript = Join-Path $scriptDir "switch-to-blue.ps1"
} else {
    $switchScript = Join-Path $scriptDir "switch-to-green.ps1"
}

& $switchScript
if ($LASTEXITCODE -ne 0) {
    Write-Host "  [ERROR] Rollback failed!" -ForegroundColor Red
    exit 1
}

# Verify rollback on live port 80
try {
    $verify = Invoke-RestMethod -Uri "http://127.0.0.1/api/version" -TimeoutSec 3
    if ($verify.release -eq $Target) {
        Write-Host "==================================================" -ForegroundColor Green
        Write-Host " ROLLBACK COMPLETED: Production restored to $Target" -ForegroundColor Green
        Write-Host "=================================================="
        exit 0
    } else {
        throw "Expected $Target but got $($verify.release)"
    }
} catch {
    Write-Host "  [ERROR] Rollback verification failed! Live version is not $Target." -ForegroundColor Red
    exit 1
}
