#!/usr/bin/env bash
# ==============================================================================
# CloudVault: Switch Production Traffic to GREEN (V2.0.0 Candidate)
# ==============================================================================
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
NGINX_CONF="$ROOT_DIR/nginx/active-upstream.conf"
BACKUP_CONF="$ROOT_DIR/nginx/active-upstream.conf.bak"

echo "=================================================="
echo " [TRAFFIC SWITCH] Target: GREEN (Port 8002)"
echo "=================================================="

# 1. Health check Green before switching (Never switch to unhealthy Green)
echo "[1/5] Verifying Green health on port 8002..."
GREEN_HEALTH=$(curl -s -m 5 http://127.0.0.1:8002/health || true)
if echo "$GREEN_HEALTH" | grep -q '"status":"healthy"'; then
    echo "  --> Green candidate instance is HEALTHY."
else
    echo "  [ERROR] Green is UNHEALTHY or unreachable! Aborting traffic switch."
    echo "  Response: $GREEN_HEALTH"
    exit 1
fi

# 2. Backup current configuration
cp "$NGINX_CONF" "$BACKUP_CONF"

# 3. Update active upstream to Green
echo "[2/5] Updating active-upstream configuration to cloudvault-green:8002..."
cat << 'EOF' > "$NGINX_CONF"
upstream active_backend {
    server cloudvault-green:8002;
}
EOF

# 4. Validate Nginx configuration
echo "[3/5] Validating Nginx configuration..."
if ! docker exec cloudvault-nginx nginx -t; then
    echo "  [ERROR] Nginx configuration test failed! Restoring backup..."
    cp "$BACKUP_CONF" "$NGINX_CONF"
    docker exec cloudvault-nginx nginx -s reload || true
    exit 1
fi

# 5. Reload Nginx safely
echo "[4/5] Reloading Nginx..."
docker exec cloudvault-nginx nginx -s reload

# 6. Verify production traffic through Nginx (Port 80)
echo "[5/5] Verifying production traffic on port 80..."
sleep 1
LIVE_VER=$(curl -s -m 5 http://127.0.0.1/api/version || true)

if echo "$LIVE_VER" | grep -q '"release":"GREEN"'; then
    echo "=================================================="
    echo " SUCCESS: Production traffic routed to GREEN (2.0.0)"
    echo " Live Response: $LIVE_VER"
    echo "=================================================="
    rm -f "$BACKUP_CONF"
    exit 0
else
    echo "  [ERROR] Verification failed! Live traffic did not reach Green."
    echo "  Rolling back to previous configuration..."
    cp "$BACKUP_CONF" "$NGINX_CONF"
    docker exec cloudvault-nginx nginx -s reload
    rm -f "$BACKUP_CONF"
    exit 1
fi
