#!/usr/bin/env bash
# ==============================================================================
# CloudVault: Health Check Automation Probe
# ==============================================================================
set -e

echo "=================================================="
echo " CLOUDVAULT AUTOMATED HEALTH-CHECK PROBE"
echo "=================================================="

# Check Blue
echo -n "Checking Blue Instance (Port 8001)... "
BLUE_RES=$(curl -s -m 3 http://127.0.0.1:8001/health || true)
if echo "$BLUE_RES" | grep -q '"status":"healthy"'; then
    BLUE_STATUS="HEALTHY (v1.0.0)"
else
    BLUE_STATUS="UNHEALTHY / DOWN"
fi
echo "$BLUE_STATUS"

# Check Green
echo -n "Checking Green Instance (Port 8002)... "
GREEN_RES=$(curl -s -m 3 http://127.0.0.1:8002/health || true)
if echo "$GREEN_RES" | grep -q '"status":"healthy"'; then
    GREEN_STATUS="HEALTHY (v2.0.0)"
else
    GREEN_STATUS="UNHEALTHY / DOWN"
fi
echo "$GREEN_STATUS"

# Check Nginx
echo -n "Checking Nginx Proxy (Port 80)... "
NGINX_HEALTH=$(curl -s -m 3 http://127.0.0.1/health || true)
if echo "$NGINX_HEALTH" | grep -q '"status":"healthy"'; then
    NGINX_STATUS="HEALTHY"
else
    NGINX_STATUS="UNHEALTHY / DOWN"
fi
echo "$NGINX_STATUS"

# Check Live Production Application
echo -n "Checking Live Production Traffic... "
LIVE_VER=$(curl -s -m 3 http://127.0.0.1/api/version || true)
LIVE_RELEASE=$(echo "$LIVE_VER" | grep -o '"release":"[^"]*"' | cut -d'"' -f4 || echo "UNKNOWN")
LIVE_VERSION=$(echo "$LIVE_VER" | grep -o '"version":"[^"]*"' | cut -d'"' -f4 || echo "UNKNOWN")

echo "ACTIVE: $LIVE_RELEASE (v$LIVE_VERSION)"

echo "--------------------------------------------------"
echo "SUMMARY:"
echo "  Blue (8001)       : $BLUE_STATUS"
echo "  Green (8002)      : $GREEN_STATUS"
echo "  Nginx Proxy (80)  : $NGINX_STATUS"
echo "  Live Production   : $LIVE_RELEASE (v$LIVE_VERSION)"
echo "--------------------------------------------------"

if [ "$NGINX_STATUS" = "HEALTHY" ] && [ "$LIVE_RELEASE" != "UNKNOWN" ]; then
    echo "RESULT: Overall Deployment Platform is HEALTHY."
    exit 0
else
    echo "RESULT: Overall Deployment Platform has FAILURES."
    exit 1
fi
